/** G3-C18-D v1.5.61 | Compact workspace header and consistency contract */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=get('public/app.js');
const html=get('public/index.html');
const css=get('public/app.css');
const server=get('src/server.mts');
const domain=get('src/domain.mts');
test('only automation workspace receives compact page-header layout',()=>{
 assert.match(js,/\.main'\)\?\.setAttribute\('data-active-panel',tab\)/);
 assert.match(css,/\.main\[data-active-panel="automation"\] \.page-head/);
 assert.match(css,/\.main\[data-active-panel="automation"\] \.workspace-trail/);
 assert.match(css,/\.main\[data-active-panel="automation"\] \.subline/);
 assert.doesNotMatch(css,/\.main\[data-active-panel="dryrun"\]/);
});
test('sticky local tabs, keyboard navigation and launcher access remain',()=>{
 for (const id of ['ux-tab-drafts','ux-tab-templates','ux-pane-drafts','ux-pane-templates','workspace-home','automation-back-library'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(css,/\.automation-workspace \.ux-navigation-bar\s*\{/);
 assert.match(css,/\.ux-navigation-bar\{\s*position:sticky;top:0/);
 assert.match(js,/ArrowLeft/);assert.match(js,/ArrowRight/);
});
test('editing and review layouts share a clear heading without changing buttons',()=>{
 assert.match(css,/\.automation-workspace \.ux-editor-anchor\s*\{/);
 assert.match(css,/\.automation-workspace \.ux-review-navigation\s*\{/);
 for(const id of ['composer-validate','composer-save','composer-export-csv','composer-review-selection-export'])
  assert.match(html,new RegExp('id="'+id+'"'));
});
test('local draft modes and production write block remain explicit',()=>{
 assert.match(domain,/1\.5\.87-uxr5b-rules-direct-management/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
