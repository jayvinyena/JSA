/** BUILD_MARKER: JSA_LOCAL_G3C17A_V1_5_52_20261117 | UX IA and NO Jira write regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
test('automatic rule library is primary entry with stable original DOM control ids',()=>{
 const nav=html.slice(html.indexOf('<div class="sidebar-scroll">'),html.indexOf('<details class="sidebar-projects">'));
 assert.ok(nav.indexOf('data-tab="automation"')<nav.indexOf('data-tab="dryrun"'));
 assert.match(js,/function enterWorkspace\(tab='automation'\)/);
 assert.match(js,/showRules\(\);selectTab\('automation'\);showLauncher\(\)/);
 assert.match(js,/enterWorkspace\('automation'\)/);
 const area=html.slice(html.indexOf('data-panel="automation"'),html.indexOf('data-panel="rules"'));
 assert.ok(area.indexOf('id="automation-draft-list"')<area.indexOf('class="automation-mode-switch"'));
 for(const id of ['automation-draft-list','automation-draft-query','automation-draft-type','rule-save','composer-save','composer-validate','composer-export-csv'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(area,/data-ux-new-rule="composer"/);
 assert.match(js,/data-ux-new-rule/);
});
test('save, read-only preview, and production write are labelled separately',()=>{
 for(const term of ['로컬 초안','변경 영향 미리보기','Jira 실제 변경 차단'])assert.ok(html.includes(term));
 assert.match(html,/예약 실행.*초안에 기록되는 설정.*실제 자동 실행.*Jira 변경/);
 assert.match(html,/Jira 변경 차단/);
 assert.match(html,/ux-basic-impact/);
 assert.match(css,/\.ux-contract-panel/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
});
test('basic rule saving asks explicit latest-condition consent BEFORE writing',async()=>{
 const start=js.indexOf("$('rule-save').addEventListener('click'");
 const end=js.indexOf("$('rule-delete').addEventListener('click'",start);
 assert.ok(start>0 && end>start);
 const body=js.slice(start,end);
 assert.ok(body.indexOf('confirm(impact)')<body.indexOf('await api('));
 let handler,queries=0,confirms=0;
 const fakeButton={addEventListener:(_type,cb)=>{handler=cb;}};
 const context={
  $:()=>fakeButton, busyRun:(_btn,cb)=>cb(),current:()=>({projectKey:'DEMO'}),
  draftFromForm:()=>({actionRuleId:'RULE-001',conditions:[],match:'ALL'}),
  state:{editingRuleId:null},
  confirm:()=>{confirms++;return false;},
  api:async()=>{queries++;throw Error('must not POST on cancellation');},
  loadRuleDrafts:async()=>{},notify:()=>{},
 };
 vm.runInNewContext(body,context);
 await handler();
 assert.equal(confirms,1);assert.equal(queries,0);
});
test('same draft API schema and CSV read-only state survive UX reorganization',()=>{
 assert.match(js,/\/api\/rule-drafts/);
 assert.match(js,/\/api\/composed-rules\/preview/);
 assert.match(js,/composer-review-selection-export/);
 assert.match(js,/composer-export-csv/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
