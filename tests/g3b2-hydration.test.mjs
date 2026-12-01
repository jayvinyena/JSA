/** BUILD_MARKER JSA_LOCAL_G4A2_V1_4_1_20261105 | Jira read-only enrichment integration tests */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JiraClient,JiraRequestError} from '../dist/jira.mjs';
import {Store} from '../dist/store.mjs';
import {validateProfile} from '../dist/domain.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {evaluateBaseline} from '../dist/baseline-evaluation.mjs';
const input={name:'Jira G3-B2',projectKey:'ABC',jiraBaseUrl:'https://demo.atlassian.net',sourceMode:'JIRA',extraJql:'status = "Done"',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold','Spec Out'],
 allowedEditorEmails:['jane@example.com'],allowedEditorDisplayNames:['Automation for Jira'],enabledRules:['RULE-001','RULE-006','RULE-003']};
const profile={...validateProfile(input),id:'p'};
function issue(key,id,status,parentKey=''){return {key,jiraId:id,summary:key,issueType:key==='ABC-1'?'Epic':'Task',status,parentKey,components:['UI'],versions:['M4'],startDate:'',dueDate:'',updated:'2026-11-05',priority:'Medium',labels:[],assignee:''};}
const a=issue('ABC-1','1001','In Progress');
const b=issue('ABC-2','1002','Done','ABC-1');
const c=issue('ABC-3','1003','In Progress','ABC-1');
const response=(payload)=>new Response(JSON.stringify(payload),{status:200,headers:{'content-type':'application/json'}});
test('G3-B2 bulk changelog paginates, tracks field editor, status transitions and accountId',async()=>{
 const calls=[];
 const client=new JiraClient('jane@example.com','token',async(url,opt)=>{
   calls.push({url,opt});
   if(url.endsWith('/myself'))return response({accountId:'acct-jane'});
   if(url.endsWith('/changelog/bulkfetch')){
     const data=JSON.parse(opt.body);assert.deepEqual(data.issueIdsOrKeys,['1002']);
     if(!data.nextPageToken)return response({issueChangeLogs:[{issueId:'1002',changeHistories:[{
       id:'1',created:'2026-10-01T09:00:00+0900',author:{accountId:'acct-jane',displayName:'Jane'},items:[{fieldId:'status',toString:'In Progress'}]
     }]}],nextPageToken:'next'});
     assert.equal(data.nextPageToken,'next');
     return response({issueChangeLogs:[{issueId:'1002',changeHistories:[{
       id:'2',created:'2026-11-01T09:00:00+0900',author:{accountId:'acct-jane',displayName:'Jane'},items:[{fieldId:'status',toString:'Done'}]
     },{id:'3',created:'2026-11-02T02:00:00Z',author:{accountId:'other',displayName:'Other'},items:[{fieldId:'duedate',fromString:'2026-11-10',toString:null}]}]}]});
   }
   throw new Error('Unexpected URL '+url);
 });
 const [row]=await client.fetchAuditedIssues(profile,[b]);
 assert.equal(row.dateHistoryComplete,true);
 assert.equal(row.lastDoneTransitionDate,'2026-11-01');
 assert.equal(row.firstProgressTransitionDate,'2026-10-01');
 assert.equal(row.latestDateEditors.dueDate.accountId,'other');
 assert.equal(row.latestDateEditors.dueDate.at,'2026-11-02T02:00:00Z');
 assert.deepEqual(row.allowedEditorAccountIds,['acct-jane']);
 assert.equal(calls.filter(c=>c.url.endsWith('/changelog/bulkfetch')).length,2);
});
test('G3-B2 full-project JQL bypasses extra filter for context only, keeps original target scoped',async()=>{
 const queries=[];
 const client=new JiraClient('x','token',async(url,opt)=>{
   const body=JSON.parse(opt.body);queries.push(body.jql);
   return response({issues:[{id:'1002',key:'ABC-2',fields:{status:{name:'Done'},issuetype:{name:'Task'},parent:{key:'ABC-1'}}}],isLast:true});
 });
 const normal=await client.fetchIssuePage(profile,null,100,false);
 const whole=await client.fetchIssuePage(profile,null,100,true);
 assert.equal(normal.issues[0].jiraId,'1002');
 assert.equal(whole.issues[0].parentKey,'ABC-1');
 assert.match(queries[0],/status = "Done"/);
 assert.equal(queries[1],'project = "ABC" ORDER BY key ASC');
});
test('G3-B2 run stores full hierarchy and history in SQLite; original target remains scoped',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'g3b2-'));
 const db=new Store(dir);
 try {
   const p=db.createProfile(validateProfile(input));
   const run=db.createDryRun(p,10,undefined,{rules:['RULE-001'],filters:{},scopeNote:'G3-B2'});
   const jira={
     fetchIssuePage:async(profile,nextToken,pageSize,whole)=>whole?{issues:[a,b,c],nextPageToken:null,isLast:true}:{issues:[a],nextPageToken:null,isLast:true},
     fetchAuditedIssues:async(profile,rows)=>rows.map(i=>({...i,dateHistoryComplete:true,latestDateEditors:{},allowedEditorAccountIds:[]}))
   };
   const stages=[];
   for(let i=0;i<15;i++) {
     const result=await advanceDryRun(db,jira,run.id);stages.push(result.stage);
     if(result.status==='SUCCESS')break;
   }
   const final=db.getRun(run.id);
   assert.equal(final.status,'SUCCESS');assert.equal(final.contextCount,3);assert.equal(final.auditCount,3);
   assert.equal(final.issueCount,1);assert.equal(final.hierarchyVerified,true);
   assert.ok(stages.includes('HISTORY'));assert.ok(stages.includes('LEDGER'));
   const details=db.getRunDetails(run.id);
   assert.equal(details.evidence.contextCount,3);
   assert.equal(details.evaluations.length,1);
   assert.equal(details.evaluations[0].issueKey,'ABC-1');
   assert.equal(details.evaluations[0].outcome,'SKIP'); // child ABC-3 still In Progress
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
test('G3-B2 protects a cleared due date edited by unauthorized account',()=>{
 const item={...b,dateHistoryComplete:true,latestDateEditors:{dueDate:{accountId:'other',displayName:'Other'}},lastDoneTransitionDate:'2026-11-03',allowedEditorAccountIds:['acct-jane']};
 const results=evaluateBaseline(profile,[item],{rules:['RULE-006'],filters:{},scopeNote:''},{truncated:false,hierarchyVerified:true}).get(item.key);
 assert.equal(results[0].outcome,'SKIP');
 assert.equal(results[0].code,'DATE_MANUAL_EDIT_PROTECTED');
});
test('G3-B2 invalid changelog pagination never commits incomplete history',async()=>{
 const client=new JiraClient('x','token',async(url,opt)=>response({issueChangeLogs:[],nextPageToken:'repeat'}));
 await assert.rejects(client.fetchAuditedIssues({...profile,allowedEditorEmails:[]},[b]),/토큰이 반복/);
});
test('G3-B2 context scope can never exceed configured full-project cap',()=>{
 const dir=mkdtempSync(join(tmpdir(),'g3b2cap-'));const db=new Store(dir);
 try {
   const p=db.createProfile(validateProfile(input));const run=db.createDryRun(p,1,undefined,{rules:['RULE-001'],filters:{},scopeNote:''});
   db.claimRun(run.id);db.commitSnapshotPage(run.id,[a],null,true);db.finishStep(run.id);
   db.claimRun(run.id);db.commitContextPage(run.id,[a,b,c],null,true);db.finishStep(run.id);
   assert.equal(db.getRun(run.id).stage,'HISTORY');
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
