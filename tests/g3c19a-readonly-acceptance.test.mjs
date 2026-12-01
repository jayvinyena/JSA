/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | redacted read-only operations acceptance snapshot */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),server=read('src/server.mts'),domain=read('src/domain.mts');
const segment=js.slice(js.indexOf('function makeOperationAcceptanceSnapshot('),js.indexOf('async function loadOperationSettings(){'));
assert.ok(segment.length>300);
function snapshot(d,r,profileId='P1'){
 const ctx={};vm.runInNewContext(segment+';this.snapshot=makeOperationAcceptanceSnapshot',ctx);
 return ctx.snapshot(d,r,profileId,'2026. 11. 18. 10:49:00');
}
const settings={settings:{enabled:true,slackEnabled:true},status:{lastStatus:'SUCCESS',lastMessage:'SECRET_FROM_MSG',lastRunId:'SECRET_RUN_ID'},lastSlack:'SECRET_LAST_SLACK_MESSAGE · 전송 성공',slackConfigured:true,webhook:'SECRET_WEBHOOK',accountEmail:'SECRET_EMAIL'};
const runs={runs:[{id:'SECRET_RUN_ID',profileId:'P1',projectKey:'SECRET_PROJECT',status:'PAUSED',lastError:'SECRET_RUN_ERROR'}, {id:'OTHER',profileId:'P2',projectKey:'OTHER_PROJECT',status:'RUNNING'}]};
test('A1 standalone operations diagnostic is an accessible, optional, read-only detail',()=>{
 assert.match(html,/<details class="ops-acceptance" id="ops-acceptance">/);
 assert.match(html,/id="ops-acceptance-text" readonly/);
 assert.match(html,/id="ops-acceptance-copy" type="button"/);
 assert.match(html,/id="ops-acceptance-feedback" role="status" aria-live="polite"/);
 assert.match(css,/\.ops-acceptance textarea\{/);
 assert.match(css,/\.ops-acceptance-actions \.button\{min-width:166px;height:36px/);
});
test('A2 report includes only safe aggregate values and not raw secrets, issue data or IDs',()=>{
 const report=snapshot(settings,runs);
 for(const value of ['SECRET_FROM_MSG','SECRET_RUN_ID','SECRET_LAST_SLACK_MESSAGE','SECRET_RUN_ERROR','SECRET_PROJECT','OTHER_PROJECT','SECRET_WEBHOOK','SECRET_EMAIL']){
  assert.ok(!report.includes(value),`raw confidential field exposed: ${value}`);
 }
 for(const value of ['예약 설정 조회: 성공','예약 Dry Run: 사용 중','최근 예약 결과: 완료','최근 Slack: 전송 성공','선택 프로젝트 조회 건수: 1건','선택 프로젝트 중단·진행: 1건','JSA_LOCAL_UXR5B_V1_5_87_20261201']) assert.ok(report.includes(value),value);
 assert.ok(report.includes('조회 범위: 최근 최대 40건'));
});
test('A3 API failure and unselected project remain unknown, not zero',()=>{
 const down=snapshot(null,null);
 assert.match(down,/예약 설정 조회: 실패·미확인/);
 assert.match(down,/Run 이력 조회: 실패·미확인/);
 assert.match(down,/선택 프로젝트 조회 건수: 확인 불가/);
 const badRuns=snapshot(settings,null);assert.match(badRuns,/Run 이력 조회: 실패·미확인/);
 const unselected=snapshot(settings,runs,null);assert.match(unselected,/현재 프로젝트 선택: 아니오/);
 assert.match(unselected,/선택 프로젝트 중단·진행: 확인 불가/);
});
test('A4 different project Run never leaks counts into selected project',()=>{
 const report=snapshot(settings,runs,'P2');
 assert.match(report,/선택 프로젝트 조회 건수: 1건/);
 assert.match(report,/선택 프로젝트 중단·진행: 1건/);
 const empty=snapshot(settings,runs,'UNKNOWN');
 assert.match(empty,/선택 프로젝트 조회 건수: 0건/);
 assert.match(empty,/선택 프로젝트 중단·진행: 0건/);
});
test('A5 rendering has no API, persistent writes, or execution side effects; copy is user initiated',()=>{
 assert.doesNotMatch(segment,/api\s*\(|fetch\s*\(|localStorage|sessionStorage|POST|PUT|DELETE|sendSlack|advanceRun/);
 assert.match(js, /renderOperationAcceptanceSnapshot\(d,recent\)/);
 assert.match(js, /renderOperationAcceptanceSnapshot\(null,null\)/);
 assert.match(js, /ops-acceptance-copy'\)\.addEventListener\('click'/);
 assert.match(js, /navigator\.clipboard\.writeText\(field\.value\)/);
 assert.match(js, /field\.focus\(\);field\.select\(\)/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
});
