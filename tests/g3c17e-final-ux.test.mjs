/** BUILD_MARKER: JSA_LOCAL_G3C17E_V1_5_56_20261117 | final UX polish; read-only safety. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(`../${file}`,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),server=read('src/server.mts');
test('primary authoring actions precede the compact always-visible safety notice',()=>{
 const library=html.slice(html.indexOf('id="automation-library-screen"'),html.indexOf('id="automation-editor-screen"'));
 assert.ok(library.indexOf('class="ux-library-lead"')<library.indexOf('class="ux-contract-panel"'));
 for(const label of ['로컬 초안','변경 영향 미리보기','Jira 실제 변경 차단'])assert.ok(library.includes(label),label);
 assert.match(css,/\.automation-workspace>\.section-title\{display:none\}/);
 assert.doesNotMatch(library,/<details[^>]*class="ux-contract-panel"/);
});
test('clear next step for empty and filtered rule collections without persistence writes',()=>{
 assert.match(js,/function renderAutomationDraftEmpty\(root,filtered\)/);
 assert.match(js,/아직 저장된 규칙이 없습니다/);
 assert.match(js,/검색 결과가 없습니다/);
 assert.match(js,/document\.querySelector\('\[data-ux-new-rule="composer"\]'\)\.click\(\)/);
 const body=js.slice(js.indexOf('function renderAutomationDraftEmpty'),js.indexOf('function openExistingDraft'));
 assert.doesNotMatch(body,/\bapi\(/);
});
test('reset control enabled only when search or type filter is active',()=>{
 assert.match(js,/const hasSearch=!!query\|\|filter!=='ALL'/);
 assert.match(js,/\$\('automation-draft-reset'\)\.disabled=!hasSearch/);
});
test('keyboard focus returns to visible heading when navigating between rule surfaces',()=>{
 assert.match(html,/id="ux-library-title" tabindex="-1"/);
 assert.match(html,/id="automation-editor-title" tabindex="-1"/);
 assert.match(js,/\$\('automation-editor-title'\)\.focus\(\{preventScroll:true\}\)/);
 assert.match(js,/\$\('ux-tab-'\+state\.libraryView\)\.focus\(\{preventScroll:true\}\)/);
 assert.match(js,/function confirmLeaveAutomationEditor\(\)/);
});
test('core draft, preview, selection, csv flows and production write block remain untouched',()=>{
 for(const id of ['rule-save','composer-save','composer-validate','composer-export-csv','composer-review-selection','automation-draft-list'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
