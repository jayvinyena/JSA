/* BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | focused action-button geometry and safety */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css=read('public/app.css');
const js=read('public/app.js');
const html=read('public/index.html');
const marker='JSA_LOCAL_UXR5C_V1_5_88_20261201';
const patch=css.slice(css.indexOf('/* G3-C18-I HF1 v1.5.67'));
test('HF1 shared 166px action-button width applies to list actions and footer toggle',()=>{
  assert.ok(patch.includes('.ops-attention-item .button,'));
  assert.ok(patch.includes('.ops-attention-footer .ops-attention-toggle{'));
  assert.match(patch, /--ops-attention-action-width:166px/);
  assert.match(patch, /width:var\(--ops-attention-action-width\)/);
  assert.match(patch, /min-width:var\(--ops-attention-action-width\)/);
  assert.match(patch, /max-width:var\(--ops-attention-action-width\)/);
  assert.match(patch, /height:36px/);
  assert.match(patch, /min-height:36px/);
});
test('HF1 right alignment and narrow view remain safe',()=>{
  assert.match(patch,/justify-content:center/);
  assert.match(patch,/text-align:center/);
  assert.match(patch,/\.ops-attention-footer \.ops-attention-toggle\{flex:0 0 var\(--ops-attention-action-width\);margin-left:auto\}/);
  assert.match(patch,/@media\(max-width:650px\)/);
  assert.match(patch,/\.ops-attention-item \.button\{margin-left:auto\}/);
});
test('HF1 controls still reuse unchanged actions and no new production write',()=>{
  assert.match(js,/label:'예약 설정 보기'/);
  assert.match(js,/label:'Slack 설정 보기'/);
  assert.match(js,/advice,label:'Dry Run 상세'/);
  assert.match(js,/toggle\.textContent=expanded\?'접기':`나머지 \$\{issues\.length-maxItems\}건 더 보기`/);
  assert.match(html,/id="ops-attention-toggle"/);
  assert.ok(js.includes(marker) && html.includes(marker));
});
