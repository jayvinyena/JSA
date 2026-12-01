/** BUILD_MARKER: JSA_LOCAL_G3C16E_H2_V1_5_30_20261110 | feedback state contract, no Jira mutation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('validation feedback is inline and accessible, not merely in the page header',()=>{
 assert.match(html,/id="composer-validation-feedback"[^>]+role="status"[^>]+aria-live="polite"/);
 assert.match(html,/id="composer-validate"[^>]*>[\s\S]*?id="composer-validation-feedback"/);
 assert.match(js,/setComposerValidation\('룰 구조를 확인하고 선택한 프로젝트의 일감을 읽기 전용으로 평가하고 있습니다/);
 assert.match(js,/setComposerValidation\(`서버 검증 완료/);
 assert.match(js,/setComposerValidation\('서버 검증 실패 · '/);
 for(const kind of ['pending','success','error'])assert.match(css,new RegExp('composer-validation-feedback\\[data-kind="'+kind+'"\\]'));
});
test('DEMO and Jira previews are explicitly differentiated and stale feedback cleared',()=>{
 assert.match(js,/if\(data\.jiraResult\)\{/);
 assert.match(js,/Jira 읽기 전용 미리보기/);
 assert.match(js,/DEMO 샘플/);
 assert.match(js,/state\.composerPreviewRevision\+=1/);
 assert.match(js,/if\(revision!==state\.composerPreviewRevision\)return/);
 assert.match(js,/clearComposerResults\(\);renderComposerConditions\(\);renderComposerActions\(\);renderComposerPreview\(\);renderComposerDraftList\(\);/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
