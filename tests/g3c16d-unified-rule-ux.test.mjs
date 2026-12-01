/** BUILD_MARKER: JSA_LOCAL_G3C16D_V1_5_27_20261109 | unified presentation and no production-write regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
test('one automation route exposes two modes without losing saved draft controls',()=>{
 assert.equal((html.match(/data-tab="automation"/g)||[]).length,1);
 assert.equal((html.match(/data-tab="conditions"|data-tab="composer"/g)||[]).length,0);
 assert.equal((html.match(/data-panel="automation"/g)||[]).length,1);
 for(const mode of ['conditions','composer']){
  assert.match(html,new RegExp('data-automation-mode="'+mode+'"'));
  assert.match(html,new RegExp('data-automation-switch="'+mode+'"'));
 }
 for(const id of ['rule-action','rule-preset','rule-name','rule-match','rule-trigger','rule-condition-rows','rule-preview','rule-save','rule-delete','rule-draft-list','composer-name','composer-trigger','composer-match','composer-action-rows','composer-condition-rows','composer-preview','composer-save','composer-delete','composer-draft-list','automation-draft-list'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(js,/function switchAutomationMode/);
 assert.match(js,/async function loadAutomationDrafts/);
 assert.match(js,/function renderUnifiedDraftList/);
 assert.match(js,/function setComposerDraft/);
});
test('both authoring modes follow same 4 phases; condition-less operators hide value inputs',()=>{
 const modeA=html.slice(html.indexOf('<div class="automation-mode-view" data-automation-mode="conditions"'),html.indexOf('<div class="automation-mode-view" data-automation-mode="composer"'));
 const modeB=html.slice(html.indexOf('<div class="automation-mode-view" data-automation-mode="composer"'),html.indexOf('<!-- /automation-editor-screen -->'));
 for(const [i,mode] of [modeA,modeB].entries()){
  const phases=['무엇을 할까요?','어떤 일감에 적용할까요?',i===0?'언제 실행할까요?':'실행 시점은 어떻게 기록할까요?','미리보기 · 저장'];
  const indexes=phases.map(x=>mode.indexOf(x));assert.ok(indexes.every(x=>x>=0));assert.deepEqual(indexes,[...indexes].sort((a,b)=>a-b));
 }
 assert.match(js,/input.hidden=\['empty','notEmpty'\]/);
 assert.match(js,/value.hidden=\['empty','notEmpty'\]/);
 assert.match(css,/\.rule-condition-row input\[hidden\]/);
 assert.match(js,/템플릿 사용 안 함/);
});
test('data isolation and production writes remain enforced by existing server contracts',()=>{
 assert.match(js,/\/api\/rule-drafts\/preview/);
 assert.match(js,/\/api\/composed-rules\/preview/);
 assert.match(js,/\/api\/rule-drafts\?/);
 assert.match(js,/\/api\/composed-rules\?/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js,/fetch\(['"]\/rest\/api\/3\/issue/);
});
