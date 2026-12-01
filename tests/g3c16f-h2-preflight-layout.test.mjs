/** BUILD_MARKER: JSA_LOCAL_G3C16F_H2_V1_5_33_20261110 | frontend-only information hierarchy */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('step 01 selects work before read-only compatibility panel',()=>{
 const first=html.indexOf('id="composer-action-rows"');
 const last=html.indexOf('id="composer-trigger"');
 const preflight=html.indexOf('class="composer-preflight"');
 const review=html.indexOf('class="automation-review-step"',preflight);
 assert.ok(first>0 && last>first && preflight>last && review>preflight);
 assert.ok(!html.slice(0,first).includes('id="composer-issue-key"'));
});
test('existing controls are unique and preserved for JavaScript handlers',()=>{
 for(const id of ['composer-capability-summary','composer-capability-refresh','composer-capability-details','composer-issue-key','composer-issue-check','composer-issue-status','composer-issue-details']){
  assert.equal(html.split('id="'+id+'"').length-1,1,id);
 }
});
test('issue lookup result auto expands while project detail remains optional',()=>{
 assert.match(js,/fold\.open=true;root\.append\(fold\)/);
 assert.match(js,/12개 실행 작업 상세 판정 보기/);
 assert.match(html,/Jira 지원 범위 확인/);
});
test('issue controls and status use separate rows with narrow-width breakpoints',()=>{
 assert.match(css,/\.composer-preflight \.composer-issue-bar\{display:grid;grid-template-columns:/);
 assert.match(css,/\.composer-preflight \.composer-issue-status/);
 assert.match(css,/@media\(max-width:470px\)/);
});
