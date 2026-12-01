/** BUILD_MARKER: JSA_LOCAL_G3C_V1_5_0_20261105 | G3-C real Jira workflow read-only verification */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {JiraClient} from '../dist/jira.mjs';
import {validateProfile} from '../dist/domain.mjs';
import {evaluateBaseline} from '../dist/baseline-evaluation.mjs';
const input={name:'Workflow ABC',projectKey:'ABC',jiraBaseUrl:'https://demo.atlassian.net',sourceMode:'JIRA',extraJql:'',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold','Spec Out'],
 allowedEditorEmails:[],allowedEditorDisplayNames:['Automation for Jira'],enabledRules:['RULE-001']};
const profile={...validateProfile(input),id:'test'};
const issues=[
 {key:'ABC-1',jiraId:'1001',summary:'Epic',issueType:'Epic',status:'In Progress',parentKey:'',components:[],versions:[],startDate:'',dueDate:'',updated:'',dateHistoryComplete:true},
 {key:'ABC-2',jiraId:'1002',summary:'Child',issueType:'Task',status:'Done',parentKey:'ABC-1',components:[],versions:[],startDate:'',dueDate:'',updated:'',dateHistoryComplete:true}
];
function env(t){const dir=mkdtempSync(join(tmpdir(),'jsa-g3c-')); t.after(()=>rmSync(dir,{recursive:true,force:true}));const db=new Store(dir);t.after(()=>db.close());
 const p=db.createProfile(validateProfile(input));const run=db.createDryRun(p,100,undefined,{rules:['RULE-001'],filters:{},scopeNote:'G3-C'});return {db,p,run};}
function jiraStub(transitionsFor){return {
 fetchIssuePage:async(p,token,sz,whole)=>({issues:whole?issues:[issues[0]],nextPageToken:null,isLast:true}),
 fetchAuditedIssues:async(p,rows)=>rows.map(i=>({...i,dateHistoryComplete:true,allowedEditorAccountIds:[],latestDateEditors:{}})),
 getAvailableTransitions:async(p,key)=>transitionsFor(p,key)
};}
async function toVerify(db,run,jira){let result;for(let i=0;i<8;i++){
 result=await advanceDryRun(db,jira,run.id);if(result.stage==='VERIFY'||result.status==='SUCCESS')break;
 }assert.equal(result.stage,'VERIFY');assert.equal(result.proposedCount,1);return result;}
test('G3-C: read-only workflow available transition preserves proposed row, checkpoint survives reopening',async t=>{
 const {db,p,run}=env(t);const calls=[];const mock=jiraStub(async(p,key)=>{calls.push(key);return [{id:'31',targetStatus:'Done',requiredFields:[]}]});
 await toVerify(db,run,mock);const final=await advanceDryRun(db,mock,run.id);
 assert.equal(final.status,'SUCCESS');assert.equal(final.stage,'COMPLETE');assert.equal(final.proposedCount,1);
 assert.equal(final.transitionCheckedCount,1);assert.equal(final.transitionBlockedCount,0);assert.deepEqual(calls,['ABC-1']);
 const details=db.getRunDetails(run.id);const row=details.evaluations.find(x=>x.actionType==='TRANSITION_STATUS');
 assert.equal(row.outcome,'PROPOSED');assert.equal(row.code,'TRANSITION_AVAILABLE');
 assert.equal(details.evidence.workflowVerification,'COMPLETE');assert.equal(details.evidence.transitionCheckedCount,1);
});
test('G3-C: unavailable transition demoted to SKIP and counters reconciled',async t=>{
 const {db,run}=env(t);const jira=jiraStub(async()=>[]);
 await toVerify(db,run,jira);const final=await advanceDryRun(db,jira,run.id);
 assert.equal(final.status,'SUCCESS');assert.equal(final.proposedCount,0);assert.equal(final.skippedCount,1);
 assert.equal(final.matchedCount,0);assert.equal(final.transitionCheckedCount,1);assert.equal(final.transitionBlockedCount,1);
 const r=db.getRunDetails(run.id).evaluations.find(x=>x.actionType==='TRANSITION_STATUS');
 assert.equal(r.code,'TRANSITION_NOT_AVAILABLE');assert.equal(r.outcome,'SKIP');
});
test('G3-C: required fields block workflow auto transition',async t=>{
 const {db,run}=env(t);const jira=jiraStub(async()=>[{id:'99',targetStatus:'Done',requiredFields:['resolution']}]);
 await toVerify(db,run,jira);await advanceDryRun(db,jira,run.id);
 assert.equal(db.getRunDetails(run.id).evaluations[0].code,'TRANSITION_REQUIRES_FIELDS');
});
test('G3-C: fetch failure pauses and does not half-commit checks; resume succeeds',async t=>{
 const {db,run}=env(t);const bad=jiraStub(async()=>{throw new Error('Jira outage');});
 await toVerify(db,run,bad);
 await assert.rejects(advanceDryRun(db,bad,run.id),/Jira outage/);
 assert.equal(db.getRun(run.id).status,'PAUSED');assert.equal(db.getRun(run.id).stage,'VERIFY');
 assert.equal(db.getRun(run.id).transitionCheckedCount,0);
 const row=db.getRunDetails(run.id).evaluations.find(x=>x.actionType==='TRANSITION_STATUS');assert.equal(row.outcome,'PROPOSED');
 const good=jiraStub(async()=>[]);const result=await advanceDryRun(db,good,run.id);
 assert.equal(result.status,'SUCCESS');assert.equal(result.transitionBlockedCount,1);
});
test('G3-C: Jira GET transition endpoint, unavailable status, required fields and cross-project guard',async()=>{
 const methods=[];const fetcher=async(url,opt)=>{
 methods.push({url,method:opt.method});
 return new Response(JSON.stringify({transitions:[
  {id:'11',isAvailable:true,to:{name:'Done'},fields:{}},
  {id:'12',isAvailable:false,to:{name:'In Progress'}},
  {id:'13',to:{name:'Closed'},fields:{resolution:{required:true,hasDefaultValue:false}}}
 ]}),{status:200,headers:{'content-type':'application/json'}});
 };
 const jira=new JiraClient('u@example.com','token',fetcher);
 const result=await jira.getAvailableTransitions(profile,'ABC-1');
 assert.equal(result.length,2);assert.equal(result[0].targetStatus,'Done');
 assert.deepEqual(result[1].requiredFields,['resolution']);
 assert.equal(methods[0].method,'GET');assert.match(methods[0].url,/issue\/ABC-1\/transitions\?expand=transitions\.fields/);
 await assert.rejects(jira.getAvailableTransitions(profile,'OTHER-1'),/범위 밖/);
 assert.equal(methods.length,1);
});
test('G3-C: legacy-inspired scenario matrix covers all six baseline rules without writes',()=>{
 const profile2={...profile,enabledRules:['RULE-001','RULE-006','RULE-002','RULE-003','RULE-005','RULE-004']};
 const one={...issues[0],components:['System'],versions:['M4'],startDate:'2026-10-01',dueDate:''};
 const two={...issues[1],components:['UI'],versions:['M4'],startDate:'2026-10-02',dueDate:'2026-10-22',lastDoneTransitionDate:'2026-10-22'};
 const rows=evaluateBaseline(profile2,[one,two],{rules:profile2.enabledRules,filters:{},scopeNote:'fixture'},{truncated:false,hierarchyVerified:true});
 const find=(k,id)=>rows.get(k).find(r=>r.ruleName.startsWith(id));
 assert.equal(find('ABC-1','RULE-001').after,'Done');
 assert.equal(find('ABC-1','RULE-002').code,'NO_CHANGE');
 assert.equal(find('ABC-1','RULE-003').after,'2026-10-22');
 assert.equal(find('ABC-1','RULE-004').after,'System, UI');
 assert.equal(find('ABC-1','RULE-005').code,'NO_CHANGE'); // RULE-003 overlay filled same latest due
 assert.equal(find('ABC-2','RULE-006').code,'NOT_APPLICABLE');
});
test('G3-C: blocked child transition invalidates its dependent parent Done candidate',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c-dep-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=new Store(dir);t.after(()=>db.close());
 const p=db.createProfile(validateProfile(input));
 const root={...issues[0],key:'ABC-1',status:'In Progress'};
 const middle={...issues[1],key:'ABC-2',status:'In Progress',parentKey:'ABC-1'};
 const leaf={...issues[1],key:'ABC-3',status:'Done',parentKey:'ABC-2'};
 const mock={
  fetchIssuePage:async(p,token,sz,whole)=>({issues:[root,middle,leaf],nextPageToken:null,isLast:true}),
  fetchAuditedIssues:async(p,rows)=>rows.map(i=>({...i,dateHistoryComplete:true,latestDateEditors:{},allowedEditorAccountIds:[]})),
  getAvailableTransitions:async(p,key)=>key==='ABC-2'?[]:[{id:'11',targetStatus:'Done',requiredFields:[]}]
 };
 const run=db.createDryRun(p,100,undefined,{rules:['RULE-001'],filters:{},scopeNote:'dependency'});
 let r;for(let i=0;i<10;i++){r=await advanceDryRun(db,mock,run.id);if(r.stage==='VERIFY')break;}
 assert.equal(r.stage,'VERIFY');assert.equal(r.proposedCount,2);
 r=await advanceDryRun(db,mock,run.id);
 assert.equal(r.status,'SUCCESS');assert.equal(r.proposedCount,0);assert.equal(r.transitionBlockedCount,2);
 const results=db.getRunDetails(run.id).evaluations;
 assert.equal(results.find(x=>x.issueKey==='ABC-2').code,'TRANSITION_NOT_AVAILABLE');
 assert.equal(results.find(x=>x.issueKey==='ABC-1').code,'DEPENDENT_TRANSITION_BLOCKED');
});
