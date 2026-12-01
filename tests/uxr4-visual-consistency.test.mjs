import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const css = read('public/app.css'), html=read('public/index.html');
const server = read('src/server.mts'), domain=read('src/domain.mts');
test('R4 common typography and scoped design tokens are present',()=>{
 for(const token of ['--uxr4-text','--uxr4-muted','--uxr4-line','--uxr4-accent','--uxr4-table-row']) assert.ok(css.includes(token),token);
 assert.match(css,/\.main \.page-head h1\{font-size:23px/);
 assert.match(css,/\.main \.button\{font-size:13px/);
 assert.match(css,/\.panel\[data-panel="dryrun"\] \.run-results-group \.table-wrap td\{font-size:13px/);
 assert.match(css,/\.dry-compare-detail-scroll td\{font-size:13px/);
});
test('R4 four task panels and all key actions are unchanged',()=>{
 for(const key of ['automation','dryrun','operations','config'])assert.match(html,new RegExp('data-panel="'+key+'"'));
 for(const id of ['dry-create','uxr3-compare-selected','dry-compare-export','save-profile','ops-overview-open-runs']) assert.ok(html.includes('id="'+id+'"'),id);
});
test('R4 does not relax Jira production write guard',()=>{
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
});
