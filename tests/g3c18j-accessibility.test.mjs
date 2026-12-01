/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | read-only in-page navigation and uniform action geometry */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),domain=read('src/domain.mts'),server=read('src/server.mts');
test('J1 operations jump is in existing sticky navigation with accessible targets',()=>{
 assert.match(html,/id="ops-section-jump"/);
 assert.match(html,/data-ops-section="summary"[^>]*aria-current="location"/);
 assert.match(html,/data-ops-section="settings"[^>]*aria-current="false"/);
 for(const id of ['records','diagnostic'])assert.match(html,new RegExp('data-ops-section="'+id+'"[^>]*aria-current="false"'));
 assert.match(html,/id="ops-overview-title" tabindex="-1"/);
 assert.match(html,/id="ops-settings-title" tabindex="-1"/);
 assert.match(html,/id="ops-form" aria-labelledby="ops-settings-title"/);
 assert.match(css,/\.workspace-quick-nav\{position:sticky/);
 assert.match(css,/\.ops-section-jump\[hidden\]\{display:none!important\}/);
});
test('J2 navigation only scrolls and focuses; no approval, API writes, or settings mutations',()=>{
 const span=js.slice(js.indexOf('function setOpsSectionCurrent'),js.indexOf('function selectTab'));
 assert.match(span,/target\.focus\(\{preventScroll:true\}\)/);
 assert.match(span,/region\.scrollIntoView\(\{behavior:reduceMotion\?'auto':'smooth',block:'start'\}\)/);
 assert.doesNotMatch(span,/api\(|fetch\(|PUT|POST|DELETE|localStorage|sessionStorage/);
 assert.match(js,/if\(opsJump\)opsJump\.hidden=tab!=='operations'/);
 assert.match(js,/addEventListener\('scroll',updateOpsSectionJump/);
});
test('J3 shared 166x36px actions and production write guard remain',()=>{
 assert.match(css,/--ops-attention-action-width:166px/);
 assert.match(css,/\.ops-attention-item \.button,\s*\.ops-attention-footer \.ops-attention-toggle/);
 assert.match(css,/height:36px/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
