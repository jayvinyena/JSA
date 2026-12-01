/** BUILD_MARKER: JSA_LOCAL_G3C16J_H1_V1_5_47_20261116 | review filter UI clarity */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
test('filter state and reset availability remain coupled to current controls',()=>{
 assert.match(js,/const filtered=mode!=='ALL'\|\|query\.trim\(\)\.length>0;/);
 assert.match(js,/composer-review-active'\)\.hidden=!filtered/);
 assert.match(js,/composer-review-reset'\)\.disabled=!filtered/);
 assert.match(js,/composer-review-controls'\)\.dataset\.filtered=/);
 assert.match(js,/composer-review-reset'\)\.disabled=true/);
});
test('input has useful label and reset starts unavailable',()=>{
 assert.match(html,/id="composer-review-active"/);
 assert.match(html,/id="composer-review-reset" type="button" disabled/);
 assert.match(html,/id="composer-review-query"[^>]*aria-describedby="composer-review-note"/);
 assert.match(js,/event\.key==='Escape'/);
});
test('presentation patch is scoped and does not change preview server or CSV',()=>{
 assert.match(css,/G3-C16J-H1 v1\.5\.47/);
 const start=js.indexOf('function filterComposerReviewRows(');
 const end=js.indexOf('function composerCsvCell(',start);
 assert.ok(start>=0&&end>start);
 assert.doesNotMatch(js.slice(start,end),/fetch\(|api\(|downloadComposerReviewCsv/);
 assert.match(js,/buildComposerReviewCsv\(snap\)/);
});
