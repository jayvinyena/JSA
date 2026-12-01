/** BUILD_MARKER: JSA_LOCAL_G3C16L_V1_5_50_20261116 | UI-only export consolidation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
function position(id){return html.indexOf('id="'+id+'"');}
test('whole and selected export controls share one explicit panel',()=>{
 for(const id of ['composer-export-panel','composer-export-csv','composer-review-selection-export','composer-export-note']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 }
 const panel=position('composer-export-panel'),whole=position('composer-export-csv'),selected=position('composer-review-selection-export');
 assert.ok(panel>position('composer-review-selection')&&panel<position('composer-sample-rows'));
 assert.ok(whole>panel&&selected>whole&&selected<position('composer-sample-rows'));
 assert.match(html,/전체는 원본 상세 스냅샷, 선택은 체크한 일감만 포함/);
 assert.match(css,/\.composer-export-panel\[hidden\]\{display:none\}/);
});
test('verified preview gates the entire panel, and selection requires an explicit issue choice',()=>{
 assert.match(js,/\$\('composer-export-panel'\)\.hidden=!available/);
 assert.match(js,/\$\('composer-review-selection-export'\)\.disabled=!selected\.length/);
 assert.match(js,/state\.composerReviewSelection\.clear\(\)/);
 assert.match(js,/function validatedComposerExportSnapshot\(\)/);
 assert.match(js,/JSA_DRYRUN_SELECTION/);
 assert.match(js,/JSA_DRYRUN_\$\{project\}_\$\{stamp\}/);
});
test('unification stays presentation-only; Jira production write remains denied',()=>{
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
