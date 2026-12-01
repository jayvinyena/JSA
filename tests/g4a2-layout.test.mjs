/** BUILD_MARKER: JSA_LOCAL_G4A2_V1_4_1_20261105 | app shell, independent menus, structured editor safety */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
test('G4-A2 keeps all interactive ids unique while sharing the rule editor workspace',()=>{
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ['rule-preset','rule-condition-rows','rule-save','composer-action-rows','composer-save','composer-condition-rows','dry-eval-rows','dry-eval-next','dry-reason-summary'])assert.ok(ids.includes(id),id);
  for(const tab of ['automation','dryrun'])assert.match(html,new RegExp(`data-panel="${tab}"`));
  for(const mode of ['conditions','composer'])assert.match(html,new RegExp(`data-automation-mode="${mode}"`));
  assert.equal((html.match(/class="editor-step"/g)||[]).length,6);
  assert.match(html,/규칙 요약/);
  assert.match(html,/실행 결과/);
});
test('G4-A2 fixed-height desktop shell and independent content scroll',()=>{
  assert.match(css,/\.shell\{display:flex;flex-direction:column;width:100%;height:100vh;height:100dvh/);
  assert.match(css,/\.layout\{flex:1 1 auto;display:grid/);
  assert.match(css,/\.main\{display:block;min-width:0;min-height:0;width:100%;max-width:none;overflow-y:auto;overflow-x:hidden/);
  assert.match(css,/\.sidebar\{position:relative;top:auto;width:100%;max-height:none;height:100%/);
  assert.match(css,/@media\(max-width:760px\)\{\s*html,body\{height:auto/);
});
test('G4-A2 resets internal scroll on menu change and does not change read-only guard',()=>{
  assert.match(js,/document\.querySelector\('\.main'\)\?\.scrollTo\(\{top:0/);
  assert.match(html,/실제 변경 0건/);
  assert.match(js,/function selectTab\(/);
  assert.doesNotMatch(js,/fetch\(['"]\/rest\/api\/3\/issue/);
});
