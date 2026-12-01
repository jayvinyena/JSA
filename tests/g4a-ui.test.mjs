/** BUILD_MARKER: JSA_LOCAL_G4A2_V1_4_1_20261105 | UI navigation/dry-run safety and legacy ID preservation */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('G4-A retains core menus, unified automation entry and both original draft functions',()=>{
  for(const tab of ['dryrun','inspect','history','automation','rules','config']){
    assert.match(html,new RegExp(`(?:data-tab|data-workspace-view)="${tab}"`));
    assert.match(html,new RegExp(`data-panel="${tab}"`));
  }
  for(const mode of ['conditions','composer'])assert.match(html,new RegExp(`data-automation-mode="${mode}"`));
  for(const id of ['rule-action','rule-save','rule-draft-list','composer-action-rows','composer-preview','composer-save','composer-draft-list','profile-rule-checkboxes'])assert.match(html,new RegExp(`id="${id}"`));
});
test('G4-A prioritizes candidate results and keeps observed records and runs accessible',()=>{
  const evalIndex=html.indexOf('data-dry-view="eval"'),historyIndex=html.indexOf('id="dry-history-screen"'),observedIndex=html.indexOf('class="raw-observed-info"');
  assert.ok(evalIndex>0&&observedIndex>evalIndex&&historyIndex>observedIndex);
  for(const id of ['dry-eval-rows','dry-work-rows','dry-run-rows','dry-eval-prev','dry-eval-next','dry-summary','dry-reason-summary'])assert.match(html,new RegExp(`id="${id}"`));
  assert.match(js,/function applyEvaluationFilter\(/);
  assert.match(js,/function openEvaluationDetail\(/);
});
test('G4-A keeps production-write guard visible and retains accessibility structure',()=>{
  assert.match(html,/READ ONLY/);
  assert.match(html,/실제 변경 0건/);
  assert.match(html,/aria-modal="true"/);
  assert.match(css,/focus-visible/);
  assert.match(css,/position:sticky/);
  assert.doesNotMatch(js,/fetch\(['"]\/rest\/api\/3\/issue/);
});
