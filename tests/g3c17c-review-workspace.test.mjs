/** BUILD_MARKER: JSA_LOCAL_G3C17E_V1_5_56_20261117 | Review UI and read-only guard */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
test('result-only review with distinct return action and preserved original controls',()=>{
 for(const id of ['ux-review-back-edit','composer-result-section','composer-review-controls','composer-review-selection','composer-sample-rows','composer-export-panel','composer-issue-advisory']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 }
 assert.match(css,/\.automation-editor-screen:not\(\.is-composer-review\) #composer-result-section\{display:none\}/);
 assert.match(css,/\.ux-review-layout\{display:grid/);
 assert.match(js,/function setupComposerReviewWorkspace\(\)/);
 assert.match(js,/function showComposerReviewScreen\(\)/);
 assert.match(js,/function leaveComposerReviewScreen\(\)/);
 assert.match(js,/state\.composerReviewOpen=true/);
 assert.match(js,/state\.composerPreviewSignature!==snap\.signature/);
 assert.match(js,/if\(target==='library'\)\{leaveComposerReviewScreen\(\);closeTemplateCreate\(\);\}/);
 assert.match(js,/function clearComposerResults\(\)\{[\s\S]*?leaveComposerReviewScreen\(\)/);
});
test('all review tools retain validated snapshot and there is no production write',()=>{
 assert.match(js,/function validatedComposerExportSnapshot\(\)/);
 assert.match(js,/function downloadComposerReviewCsv\(\)/);
 assert.match(js,/function downloadComposerSelectedCsv\(\)/);
 assert.match(js,/state\.composerReviewSelection\.clear\(\)/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
