/** BUILD_MARKER: JSA_LOCAL_G3C17E_V1_5_56_20261117 | CSS-only design system acceptance. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
test('unified design system supplies theme tokens, readable typography and visible focus',()=>{
 assert.match(css,/G3-C17-D v1\.5\.55/);
 for(const s of ['--ink:', '--line:', '--brand:', '--ds-control-height:', "font-family:'Pretendard'",'.button.primary','.table-wrap thead th','.editor-step','.ux-review-overview']) assert.ok(css.includes(s),s);
 assert.match(css,/:focus-visible\s*\{outline:3px solid/);
});
test('viewport/zoom responsive contracts and no injected external font files',()=>{
 for(const width of [1366,1100,920,760,480])assert.ok(css.includes(`max-width:${width}px`),String(width));
 assert.doesNotMatch(css,/@import\s+url\(/);
 assert.doesNotMatch(css,/@font-face/);
});
test('core review navigation, selection and CSV controls remain',()=>{
 for(const id of ['automation-library-screen','automation-editor-screen','composer-result-section','composer-review-controls','composer-export-panel','composer-review-selection']){
  assert.ok(html.includes(`id="${id}"`),id);
 }
 assert.match(js,/function showComposerReviewScreen\(\)/);
 assert.match(js,/function downloadComposerSelectedCsv\(\)/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
