/** BUILD_MARKER JSA_LOCAL_G3C11_V1_5_15_20261109 | scoped missing-parent resolution regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {JiraClient,JiraRequestError} from '../dist/jira.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {validateProfile} from '../dist/domain.mjs';
import {DEMO_ISSUES,DEMO_ID} from '../dist/demo.mjs';
import {evaluateBaseline} from '../dist/baseline-evaluation.mjs';
const input={name:'H2 mock',projectKey:'ABC',jiraBaseUrl:'https://mock.atlassian.net',sourceMode:'JIRA',
 extraJql:'',targetMilestone:'',allowedEditorEmails:[],allowedEditorDisplayNames:[],
 enabledRules:['RULE-001','RULE-002','RULE-003','RULE-004','RULE-006'],
 doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold']};
const issue=(key,parentKey='',type='Task',status='In Progress')=>({key,jiraId:key.replace('ABC-','10'),summary:key,
 issueType:type,status,parentKey,components:[],versions:['M4'],startDate:'',dueDate:'',updated:''});
function context(t){const dir=mkdtempSync(join(tmpdir(),'jsa-h2-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=new Store(dir);t.after(()=>db.close());const p=db.createProfile(validateProfile(input));
 return {db,p};}
function start(db,p,target,contextRows){
 const run=db.createDryRun(p,40,undefined,{rules:['RULE-001'],filters:{},scopeNote:''});
 db.claimRun(run.id);db.commitSnapshotPage(run.id,[target],null,true);db.finishStep(run.id);
 db.claimRun(run.id);db.commitContextPage(run.id,contextRows,null,true);db.finishStep(run.id);
 return run.id;
}
const row=(result,key,rule)=>result.get(key).find(x=>x.ruleName.startsWith(rule));

test('H2 unrelated orphan does not invalidate intact target-branch rules',t=>{
 const {db}=context(t);const profile=db.getProfile(DEMO_ID);
 const data=DEMO_ISSUES.map(x=>x.key==='DEMO-108'?{...x,parentKey:'DEMO-999'}:x);
 const res=evaluateBaseline(profile,data,{rules:['RULE-001','RULE-003','RULE-004'],filters:{},scopeNote:''},
  {truncated:false,hierarchyVerified:true});
 assert.notEqual(row(res,'DEMO-101','RULE-001').code,'INCOMPLETE_HIERARCHY');
 assert.notEqual(row(res,'DEMO-101','RULE-003').code,'INCOMPLETE_HIERARCHY');
 assert.notEqual(row(res,'DEMO-101','RULE-004').code,'INCOMPLETE_HIERARCHY');
 assert.equal(row(res,'DEMO-108','RULE-004').code,'NOT_EPIC'); // no hierarchy needed for non-Epic
});

test('H2 missing ancestor affects only its own known descendant chain',t=>{
 const {db}=context(t);const profile=db.getProfile(DEMO_ID);
 const data=DEMO_ISSUES.map(x=>x.key==='DEMO-103'?{...x,issueType:'Epic',parentKey:'DEMO-999'}:x);
 const res=evaluateBaseline(profile,data,{rules:['RULE-001','RULE-003','RULE-004'],filters:{},scopeNote:''},
  {truncated:false,hierarchyVerified:true});
 assert.equal(row(res,'DEMO-103','RULE-004').code,'INCOMPLETE_HIERARCHY');
 assert.equal(row(res,'DEMO-108','RULE-004').code,'NOT_EPIC');
 assert.equal(row(res,'DEMO-103','RULE-001').code,'INCOMPLETE_HIERARCHY');
 assert.match(row(res,'DEMO-103','RULE-004').reason,/DEMO-999/);
 assert.notEqual(row(res,'DEMO-104','RULE-004').code,'INCOMPLETE_HIERARCHY');
});

test('H2 global incomplete scan remains blocked, independently of branch-local exceptions',t=>{
 const {db}=context(t);const profile={...db.getProfile(DEMO_ID),extraJql:'status = Done'};
 const res=evaluateBaseline(profile,DEMO_ISSUES,{rules:['RULE-001'],filters:{},scopeNote:''},
  {truncated:true,hierarchyVerified:false});
 assert.equal(row(res,'DEMO-101','RULE-001').code,'INCOMPLETE_HIERARCHY');
 assert.match(row(res,'DEMO-101','RULE-001').reason,/조회 상한|추가 JQL/);
});

test('H2 unrelated missing parent does not enter targeted parent-resolution stage',t=>{
 const {db,p}=context(t);const target=issue('ABC-1','','Epic');const orphan=issue('ABC-2','ABC-999');
 const id=start(db,p,target,[target,orphan]);
 assert.equal(db.getRun(id).stage,'HISTORY');
 assert.equal(db.getRun(id).contextCount,2);
});

test('H2 targeted missing parent enters PARENTS; resolved parent returns to HISTORY checkpoint',async t=>{
 const {db,p}=context(t);const target=issue('ABC-3','ABC-2');const other=issue('ABC-7','ABC-999');
 const id=start(db,p,target,[target,other]);
 assert.equal(db.getRun(id).stage,'PARENTS');
 const parent=issue('ABC-2','','Epic');let calls=0;
 const jira={fetchMissingParents:async (_p,keys)=>{calls++;assert.deepEqual(keys,['ABC-2']);return [parent];}};
 const run=await advanceDryRun(db,jira,id);
 assert.equal(calls,1);assert.equal(run.stage,'HISTORY');assert.equal(run.contextCount,3);
 const parents=db.db.prepare('SELECT parent_key,outcome FROM run_parent_probes WHERE run_id=?').all(id);
 assert.deepEqual(parents.map(x=>({...x})),[{parent_key:'ABC-2',outcome:'RESOLVED'}]);
 const otherChild=issue('ABC-8','ABC-7');
 const res=evaluateBaseline(p,[target,other,parent,otherChild].map(i=>({...i,dateHistoryComplete:true})),
  {rules:['RULE-001'],filters:{},scopeNote:''},{truncated:false,hierarchyVerified:true});
 assert.notEqual(row(res,'ABC-3','RULE-001').code,'INCOMPLETE_HIERARCHY');
 assert.equal(row(res,'ABC-7','RULE-001').code,'INCOMPLETE_HIERARCHY');
});

test('H2 unavailable target parent is probed once, not retried or assumed deleted',async t=>{
 const {db,p}=context(t),target=issue('ABC-3','ABC-2');const id=start(db,p,target,[target]);
 const result=await advanceDryRun(db,{fetchMissingParents:async()=>[]},id);
 assert.equal(result.stage,'HISTORY');
 assert.equal(result.contextCount,1);
 assert.deepEqual(db.db.prepare('SELECT parent_key,outcome FROM run_parent_probes WHERE run_id=?').all(id).map(x=>({...x})),
  [{parent_key:'ABC-2',outcome:'NOT_VISIBLE_OR_MISSING'}]);
});

test('H2 recursively hydrates newly discovered ancestor with bounded checkpoints',async t=>{
 const {db,p}=context(t),target=issue('ABC-3','ABC-2');const id=start(db,p,target,[target]);
 let calls=0;
 const jira={fetchMissingParents:async(_p,keys)=>{calls++;return keys.map(k=>k==='ABC-2'?issue('ABC-2','ABC-1'):issue('ABC-1'));}};
 const first=await advanceDryRun(db,jira,id);assert.equal(first.stage,'PARENTS');
 const second=await advanceDryRun(db,jira,id);assert.equal(second.stage,'HISTORY');
 assert.equal(second.contextCount,3);assert.equal(calls,2);
});

test('H2 parent lookup is same-project read only and maps Jira parent fields',async()=>{
 const calls=[];
 const client=new JiraClient('email@example.com','token',async(url,opts)=>{
  calls.push({url,opts});return new Response(JSON.stringify({issues:[{key:'ABC-2',id:'1002',fields:{summary:'Parent',issuetype:{name:'Epic'},status:{name:'In Progress'},parent:{key:'ABC-1'},components:[],fixVersions:[]}}],isLast:true}),{status:200,headers:{'content-type':'application/json'}});
 });
 const p=validateProfile(input);
 const result=await client.fetchMissingParents(p,['ABC-2']);
 assert.equal(result[0].parentKey,'ABC-1');assert.equal(result[0].jiraId,'1002');
 assert.equal(calls.length,1);assert.equal(calls[0].opts.method,'POST');
 assert.match(JSON.parse(calls[0].opts.body).jql,/project = "ABC" AND key in \("ABC-2"\)/);
 await assert.rejects(client.fetchMissingParents(p,['DEF-22']),/프로젝트 범위/);
 await assert.rejects(client.fetchMissingParents(p,['ABC-2','ABC-2']),/프로젝트 범위/);
 assert.equal(calls.length,1);
});

test('H2 unexpected parent lookup response is rejected without accepting unrelated data',async()=>{
 const client=new JiraClient('e','t',async()=>new Response(JSON.stringify({issues:[{key:'ABC-99',id:'99',fields:{}}],isLast:true}),{status:200}));
 await assert.rejects(client.fetchMissingParents(validateProfile(input),['ABC-2']),/키·ID/);
});

test('H2 failed parent read pauses without corrupting context or marking probe',async t=>{
 const {db,p}=context(t),target=issue('ABC-3','ABC-2');const id=start(db,p,target,[target]);
 await assert.rejects(advanceDryRun(db,{fetchMissingParents:async()=>{throw new Error('connection fail')}},id),/connection fail/);
 const run=db.getRun(id);assert.equal(run.stage,'PARENTS');assert.equal(run.status,'PAUSED');
 assert.equal(db.db.prepare('SELECT COUNT(*) n FROM run_parent_probes WHERE run_id=?').get(id).n,0);
 assert.equal(run.contextCount,1);
});
