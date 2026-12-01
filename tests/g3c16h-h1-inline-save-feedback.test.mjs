/** BUILD_MARKER: JSA_LOCAL_G3C16H_H1_V1_5_43_20261111 | Inline save feedback and result navigation */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('public/index.html',root),'utf8');
const js = readFileSync(new URL('public/app.js',root),'utf8');
const css = readFileSync(new URL('public/app.css',root),'utf8');
const server = readFileSync(new URL('src/server.mts',root),'utf8');

test('save error and success are accessible adjacent to controls, with independent preview feedback',()=>{
 assert.match(html,/id="composer-save-feedback"[^>]*role="status"[^>]*aria-live="polite"/);
 const composer=html.slice(html.indexOf('id="composer-flow-strip"'));
 assert.ok(composer.indexOf('id="composer-save"') < composer.indexOf('id="composer-save-feedback"'));
 assert.ok(composer.indexOf('id="composer-save-feedback"') < composer.indexOf('id="composer-validation-feedback"'));
 assert.match(js,/setComposerSaveFeedback\('초안 저장 실패 · '\+e\.message/);
 assert.match(js,/setComposerSaveFeedback\('초안 저장 완료 · 현재 작성 내용이 로컬에 저장됐습니다/);
 assert.match(js,/function clearComposerResults\(\)\{\s*setComposerSaveFeedback\(''\)/);
 assert.match(css,/\.composer-save-feedback\[data-kind="error"\]/);
});
test('result navigation exposes estimated count without claiming write or approval',()=>{
 assert.match(js,/\$\('composer-result-jump'\)\.textContent=`미리보기 결과 보기 · 변경 예상/);
 assert.match(js,/target\.focus\(\{preventScroll:true\}\)/);
 assert.match(js,/\$\('composer-result-jump'\)\.hidden=!preview/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
