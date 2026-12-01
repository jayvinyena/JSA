/** BUILD_MARKER: JSA_LOCAL_G3C16E_H1_V1_5_29_20261110 | direct 12-action selection UI regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMPOSER_SCHEMA} from '../dist/composed-rules.mjs';

test('12 supported action operations are directly discoverable from a single grouped picker',()=>{
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.equal(COMPOSER_SCHEMA.actions.length,12);
 assert.equal(new Set(COMPOSER_SCHEMA.actions.map(a=>a.type)).size,12);
 assert.match(js,/const typePicker=el\('select'\)/);
 assert.match(js,/state\.composerSchema\.categories\.forEach\(c=>\{/);
 assert.match(js,/const matches=state\.composerSchema\.actions\.filter\(x=>x\.category===c\.id\)/);
 assert.match(js,/matches\.forEach\(m=>\{/);
 assert.match(js,/typePicker\.addEventListener\('change'/);
 assert.match(js,/state\.composerActions\[i\]=newAction\(typePicker\.value\)/);
 assert.match(html,/12종 지원/);
 assert.match(html,/한 규칙에 최대 5개/);
 assert.doesNotMatch(js,/작업 \$\{i\+1\} 분류/);
});
