/** BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_3_20261105 | In-context parity feedback regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const script=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
test('v1.5.3: file picker must not force parent page scroll',()=>{
 assert.doesNotMatch(script,/scrollIntoView\(\{block:'nearest',behavior:'smooth'\}\)/);
 assert.match(script,/setParityFeedback\(`\$\{file.name\} 불러오기 완료/);
});
test('v1.5.3: busy action buttons unlock even on errors',()=>{
 assert.match(script,/finally\{state.busy=false;button.textContent=old;button.disabled=false;/);
 assert.match(script,/비교 실패 ·/);
 assert.match(script,/비교 완료 · 일치/);
});
test('v1.5.3: parity states are locally visible, accessible and safe',()=>{
 assert.match(html,/<div(?=[^>]*id="parity-feedback")(?=[^>]*role="status")(?=[^>]*aria-live="polite")[^>]*>/);
 for(const s of ['pending','success','error','warning'])assert.ok(css.includes(`.parity-feedback[data-kind="${s}"]`));
 assert.match(script,/비교는 완료되었으나 기록 목록을 갱신하지 못했습니다/);
 assert.doesNotMatch(script,/\/rest\/api\/3\/issue\//);
});
