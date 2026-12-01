/** BUILD_MARKER: JSA_LOCAL_G3C16C_V1_5_26_20261109 | mock approval/step/pause/resume/safety */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {Store} from '../dist/store.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
const file=(s)=>readFileSync(new URL('../'+s,import.meta.url),'utf8');
async function setup(t,commands){
 const dir=mkdtempSync(join(tmpdir(),'jsa-c16c-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=new Store(dir),p=db.getProfile(DEMO_ID);
 const run=db.createDryRun(p,100,undefined,{rules:p.enabledRules,filters:{},scopeNote:'G3C16C sandbox test'});
 let out;for(let i=0;i<16;i++){out=await advanceDryRun(db,{},run.id);if(out.status==='SUCCESS')break;}
 assert.equal(out.status,'SUCCESS');
 const input={runId:run.id,profileId:p.id,projectKey:p.projectKey,jiraSite:p.jiraBaseUrl,
  candidateFingerprint:'a'.repeat(64),planHash:'b'.repeat(64),commands};
 return {db,dir,run,input};
}
const commands=[
 {ordinal:1,issueKey:'DEMO-101',actionType:'SET_DUE_DATE',field:'dueDate',before:'',after:'2026-11-12'},
 {ordinal:2,issueKey:'DEMO-102',actionType:'SET_START_DATE',field:'startDate',before:'2026-11-01',after:'2026-11-10'}
];
test('sandbox execution persists exact-once progress, pause/restart/resume, and never grants production approval',async t=>{
 let {db,dir,run,input}=await setup(t,commands);
 const review=db.prepareExecutionReview(input);
 let mock=db.approveMockExecution(run.id,review.id);
 assert.equal(mock.status,'APPROVED');assert.equal(mock.mockApprovalGranted,true);
 assert.equal(mock.approvalGranted,false);assert.equal(mock.productionWritesEnabled,false);
 assert.throws(()=>db.approveMockExecution(run.id,review.id),/다시 승인/);
 mock=db.advanceMockExecution(run.id);assert.equal(mock.completedCount,1);assert.equal(mock.status,'RUNNING');
 mock=db.changeMockExecution(run.id,'PAUSE');assert.equal(mock.status,'PAUSED');
 assert.throws(()=>db.advanceMockExecution(run.id),/일시중지/);
 db.close();db=new Store(dir);
 assert.equal(db.getMockExecution(run.id).status,'PAUSED');
 mock=db.changeMockExecution(run.id,'RESUME');assert.equal(mock.status,'APPROVED');
 mock=db.advanceMockExecution(run.id);assert.equal(mock.status,'COMPLETE');assert.equal(mock.completedCount,2);
 assert.throws(()=>db.advanceMockExecution(run.id),/승인/);
 assert.throws(()=>db.changeMockExecution(run.id,'RESUME'),/현재 상태/);
 assert.throws(()=>db.changeMockExecution(run.id,'CANCEL'),/현재 상태/);
 const latest=db.prepareExecutionReview(input);
 assert.notEqual(latest.id,review.id);
 assert.throws(()=>db.approveMockExecution(run.id,latest.id),/중복 실행/);
 db.close();
});
test('sandbox fails closed for duplicate fields, stale current values, superseded reviews and expiry',async t=>{
 const {db,dir,run,input}=await setup(t,commands);
 const dupe=db.prepareExecutionReview({...input,commands:[...commands,{...commands[0],ordinal:3,field:'startDate,dueDate'}]});
 assert.throws(()=>db.approveMockExecution(run.id,dupe.id),/동일 일감/);
 const ok=db.prepareExecutionReview(input);db.approveMockExecution(run.id,ok.id);
 const sqlite=new DatabaseSync(join(dir,'automation.sqlite'));
 sqlite.prepare("UPDATE execution_review_commands SET mock_value='DRIFT' WHERE review_id=? AND ordinal=1").run(ok.id);
 let mock=db.advanceMockExecution(run.id);
 assert.equal(mock.status,'BLOCKED');assert.equal(mock.completedCount,0);
 assert.throws(()=>db.changeMockExecution(run.id,'RESUME'),/현재 상태/);
 const next=db.prepareExecutionReview(input);
 assert.equal(db.getMockExecution(run.id).status,'BLOCKED');
 sqlite.prepare("UPDATE execution_reviews SET expires_at='2001-01-01T00:00:00.000Z' WHERE id=?").run(next.id);
 assert.equal(db.getLatestExecutionReview(run.id).status,'EXPIRED');
 assert.throws(()=>db.approveMockExecution(run.id,next.id),/만료/);
 sqlite.close();db.close();
});
test('review replacement invalidates an unfinished mock session, pure mock path never imports a Jira write port',async t=>{
 const {db,run,input}=await setup(t,commands);
 const first=db.prepareExecutionReview(input);db.approveMockExecution(run.id,first.id);
 const next=db.prepareExecutionReview(input);
 assert.notEqual(first.id,next.id);
 assert.equal(db.getMockExecution(run.id).status,'INVALIDATED');
 assert.throws(()=>db.advanceMockExecution(run.id),/일시중지/);
 assert.match(file('src/server.mts'),/\/api\/production\/execute/);
 assert.match(file('src/server.mts'),/writeJson\(res,403/);
 assert.doesNotMatch(file('src/store.mts'),/editIssueOnce|transitionIssueOnce/);
 assert.match(file('public/index.html'),/id="g3c16c-mock-panel"/);
 db.close();
});
