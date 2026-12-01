/** BUILD_MARKER: JSA_LOCAL_G3C18E_V1_5_62_20261117 | view-only contextual quick navigation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=src('public/index.html'),js=src('public/app.js'),css=src('public/app.css'),server=src('src/server.mts');
test('one navigation bar with all existing operational and settings screens',()=>{
 assert.equal((html.match(/id="workspace-quick-nav"/g)||[]).length,1);
 assert.match(html,/aria-label="현재 작업 영역의 빠른 이동"/);
 for(const tab of ['automation','rules','dryrun','history','operations','inspect','config','accounts'])assert.equal((html.match(new RegExp('data-workspace-view="'+tab+'"','g'))||[]).length,1);
 assert.match(css,/\.workspace-quick-nav\{position:sticky/);
 assert.match(css,/\.workspace-quick-links>\[hidden\]/);
});
test('context grouping follows task domains and keeps guarded existing panel navigation',()=>{
 const code=js.slice(js.indexOf('const workspaceNavigationGroups='),js.indexOf('function selectTab(tab)'));
 assert.match(code,/rules:\{label:'규칙'/);
 assert.match(code,/settings:\{label:'설정 및 연결'/);
 assert.match(code,/views:\['config','accounts','inspect','history'\]/);
 assert.match(code,/const uxr1PrimaryTabs=\{/);
 assert.match(code,/history:'config'/);
 assert.match(code,/nav.hidden=!group\|\|tab==='automation'\|\|tab==='dryrun'/);
 assert.match(code,/button.setAttribute\('aria-current'/);
 assert.match(code,/state.selectedId/);
 assert.doesNotMatch(code,/api\(|fetch\(|sessionStorage|POST|DELETE|PUT/);
});
test('all navigation goes through existing guarded selectTab function',()=>{
 assert.match(js,/button\.addEventListener\('click',\(\)=>selectTab\(button\.dataset\.workspaceView\)\)/);
 assert.match(js,/syncWorkspaceQuickNavigation\(tab\)/);
 assert.match(js,/if\(!confirmLeaveAutomationEditor\(\)\)return;/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
