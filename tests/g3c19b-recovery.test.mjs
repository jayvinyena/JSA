/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | read-only recovery triage */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('public/index.html'),css=read('public/app.css'),js=read('public/app.js');
const start=js.indexOf('function recommendOperationRecovery('),end=js.indexOf('function renderOperationAcceptanceSnapshot(');
assert.ok(start>=0&&end>start);
const recoverySource=js.slice(start,end);
const context={};vm.runInNewContext(recoverySource+';this.recommend=recommendOperationRecovery',context);
const recommend=(d,r,profile='P1')=>Array.from(context.recommend(d,r,profile),x=>({...x}));
const settings=(overrides={})=>({settings:{enabled:true,slackEnabled:true,...overrides.settings},status:{lastStatus:'SUCCESS',lastMessage:'Secret please',...overrides.status},lastSlack:'전송 성공',slackConfigured:true,running:false,...overrides});
const history=(records=[])=>({runs:records});
const item=(code,rows)=>rows.find(x=>x.code===code);
test('B1 diagnostic UI is semantic and actions share existing 166x36 size',()=>{
 assert.match(html,/id="ops-recovery-list" role="list" aria-live="polite"/);
 assert.match(html,/id="ops-recovery-status" role="status" aria-live="polite"/);
 assert.match(html,/진단 상세 열기/);
 assert.match(css,/\.ops-recovery-item \.button\{[^}]*width:166px;min-width:166px;max-width:166px;[^}]*height:36px;/);
});
test('B2 settings unknown is not interpreted as 0 or disabled',()=>{
 const items=recommend(null,null);
 assert.deepEqual(items.map(x=>x.code),['SETTINGS_UNKNOWN']);
 assert.equal(items[0].action,'refresh');
});
test('B3 Run history failure remains unknown and takes priority over empty history',()=>{
 const items=recommend(settings(),null);
 assert.equal(items[0].code,'RUNS_UNKNOWN');
 assert.equal(item('RUNS_EMPTY',items),undefined);
});
test('B4 schedule and Slack incidents are prioritized and manual only',()=>{
 const d=settings({settings:{enabled:true,slackEnabled:true},status:{lastStatus:'BLOCKED',lastMessage:'SECRET'},lastSlack:'SECRET WEBHOOK 전송 실패'});
 const items=recommend(d,history());
 assert.ok(item('SCHEDULE_ISSUE',items));assert.ok(item('SLACK_FAILED',items));
 assert.equal(item('SLACK_FAILED',items).action,'slack');
 assert.equal(item('SCHEDULE_ISSUE',items).action,'schedule');
});
test('B5 only selected project history is counted and raw values cannot leak',()=>{
 const d=settings({lastSlack:'전송 성공',webhook:'TOP_SECRET'});
 const records=history([
  {id:'SENSITIVE_RUN_ID',profileId:'P1',status:'ERROR',projectKey:'SECRET_PROJECT',lastError:'SECRET_ERROR'},
  {id:'OTHER_RUN_ID',profileId:'P2',status:'PAUSED',projectKey:'OTHER_SECRET'},
  {id:'THIRD_RUN_ID',profileId:'P1',status:'PAUSED'}
 ]);
 const a=recommend(d,records,'P1');
 assert.equal(item('RUN_ERRORS',a)?.action,'dryrun');
 assert.equal(item('RUN_PENDING',a)?.action,'dryrun');
 assert.match(item('RUN_ERRORS',a).detail,/1건/);
 const text=JSON.stringify(a);
 for(const secret of ['TOP_SECRET','SENSITIVE_RUN_ID','OTHER_RUN_ID','SECRET_PROJECT','SECRET_ERROR','OTHER_SECRET'])assert.ok(!text.includes(secret));
 const b=recommend(d,records,'P2');assert.equal(item('RUN_ERRORS',b),undefined);assert.equal(item('RUN_PENDING',b)?.code,'RUN_PENDING');
});
test('B6 no history, schedule off and missing profile have distinct advice',()=>{
 const off=recommend(settings({settings:{enabled:false}}),history());
 assert.ok(item('SCHEDULE_OFF',off));assert.ok(item('RUNS_EMPTY',off));
 const unselected=recommend(settings(),history(),null);
 assert.ok(item('PROFILE_UNKNOWN',unselected));assert.equal(item('RUNS_EMPTY',unselected),undefined);
 const blank=recommend(settings({status:{lastStatus:'NOT_STARTED',lastRunId:null}}),history());
 assert.ok(item('SCHEDULE_EMPTY',blank));
});
test('B7 all healthy states render one no-action item',()=>{
 const healthy=recommend(settings(),history([{profileId:'P1',status:'DONE'}]));
 assert.deepEqual(healthy.map(x=>x.code),['CHECK_OK']);
 assert.equal(healthy[0].action,null);
});
test('B8 recovery handlers never call write/execute APIs or store persistent state',()=>{
 assert.doesNotMatch(recoverySource,/\bapi\s*\(|\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bPOST\b|\bPUT\b|\bDELETE\b|advanceRun|sendSlack|saveSettings/);
 assert.match(recoverySource,/if\(item\.action==='refresh'\)loadOperationSettings\(\)/);
 assert.match(recoverySource,/else if\(item\.action==='dryrun'\)selectTab\('dryrun'\)/);
 assert.match(js,/renderOperationRecovery\(d,recent\)/);
 assert.match(js,/renderOperationRecovery\(null,null\)/);
});
