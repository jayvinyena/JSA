/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | Final operations density without behavior changes */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('public/index.html'),css=read('public/app.css'),js=read('public/app.js'),domain=read('src/domain.mts'),server=read('src/server.mts');
test('G3C19G: operations sections remain numbered and have one unique accessible header each',()=>{
 for(const [num,id] of [['01','ops-overview-title'],['02','ops-records-title'],['03','ops-diagnostic-title'],['04','ops-settings-title']]){
  assert.match(html,new RegExp('class="ops-cluster-number" aria-hidden="true">'+num+'</span><h3 id="'+id+'"'));
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 }
 for(const name of ['summary','records','diagnostic','settings'])assert.match(html,new RegExp('data-ops-section="'+name+'"'));
});
test('G3C19G: diagnostic trigger distinct from section heading; substeps nested under settings',()=>{
 assert.match(html,/<h3 id="ops-diagnostic-title" tabindex="-1">운영 진단<\/h3>/);
 assert.match(html,/<summary>진단 상세 열기 <span>권장 조치 · 점검 요약<\/span><\/summary>/);
 assert.match(html,/<div class="config-block-title"><span>4\.1<\/span><div><h3>영업일 예약 실행<\/h3>/);
 assert.match(html,/<div class="config-block-title"><span>4\.2<\/span><div><h3>Slack 알림<\/h3>/);
 assert.match(css,/G3-C19-G v1\.5\.75/);
 assert.match(css,/\.panel\[data-panel="operations"\] > \.section-title\{display:none\}/);
});
test('G3C19G: all existing operations IDs, actions and safe state remain',()=>{
 for(const id of ['ops-overview-open-runs','ops-overview-settings','ops-attention-list','ops-next-check-list','ops-overview-recent-list','ops-recovery-list','ops-recovery-toggle','ops-acceptance-copy','ops-save','ops-slack-test','ops-refresh']) assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 const jump=js.slice(js.indexOf('function jumpToOpsSection('),js.indexOf('function selectTab('));
 assert.doesNotMatch(jump,/\b(?:fetch|api)\s*\(|\bPOST\b|\bPUT\b/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
});
