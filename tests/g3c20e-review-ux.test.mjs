/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | CSV review scope and server count integrity */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const js=read('public/app.js'),html=read('public/index.html'),css=read('public/app.css');
const extract=(from,to)=>js.slice(js.indexOf(from),js.indexOf(to,js.indexOf(from)));
const context={};
vm.runInNewContext(extract('function describeDryCompareExportScope(','function renderDryCompareExportScope(')+extract('function isDryCompareExportCountConsistent(','/* G3-C20-A'),context);
const e={profileId:'demo',before:'run-before',after:'run-after',kind:'VALUE_CHANGED',issue:'DEMO-123',rule:'RULE-001',total:55};
const inputs={kind:'VALUE_CHANGED',issue:'DEMO-123',rule:'RULE-001'};
test('E1 applied scope makes filter/type/count explicit; zero means metadata-only CSV',()=>{
 const ready=context.describeDryCompareExportScope(e,inputs,'ready');
 assert.equal(ready.status,'ready');
 for(const token of ['후보값 변경','DEMO-123','RULE-001','55건'])assert.ok(ready.text.includes(token),token);
 const zero=context.describeDryCompareExportScope({...e,total:0},inputs,'ready');
 assert.equal(zero.status,'ready');assert.match(zero.text,/메타데이터만 저장/);
});
test('E2 edited search fields can never be presented as a ready applied scope',()=>{
 assert.equal(context.describeDryCompareExportScope(e,{...inputs,issue:'DEMO-999'},'ready').status,'dirty');
 assert.equal(context.describeDryCompareExportScope(e,{...inputs,kind:'ALL'},'ready').status,'dirty');
 assert.equal(context.describeDryCompareExportScope(null,inputs,'loading').status,'loading');
 assert.equal(context.describeDryCompareExportScope(null,inputs,'blocked').status,'blocked');
});
test('E3 export count mismatch, missing/malformed header are rejected before download',()=>{
 const matches=(v,n)=>context.isDryCompareExportCountConsistent(v,n);
 assert.equal(matches('55',55),true);assert.equal(matches('0',0),true);
 for(const val of ['54','055','5.5','',null,'-1','NaN','9999999999999999999'])assert.equal(matches(val,55),false,String(val));
 assert.equal(matches('55',NaN),false);
 const exportBody=extract('async function exportDryRunCandidateCsv(){','const stageLabels=');
 assert.ok(exportBody.indexOf('isDryCompareExportCountConsistent')<exportBody.indexOf('response.blob()'));
 assert.doesNotMatch(exportBody,/\/api\/production\/execute|\bPUT\b|\bPOST\b|\bDELETE\b/);
});
test('E4 review is accessible, scoped to comparison panel and visually distinguishable',()=>{
 for(const id of ['dry-compare-export-state','dry-compare-export-scope','dry-compare-export','dry-compare-detail-search'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/class="dry-compare-export-scope" role="status" aria-live="polite"/);
 assert.match(css,/#dry-compare-export-state\[data-status="dirty"\]/);
 assert.match(css,/#dry-compare-export-state\[data-status="ready"\]/);
 assert.match(js,/renderDryCompareExportScope\('dirty'\)/);
 assert.match(js,/renderDryCompareExportScope\('loading'\)/);
 assert.match(js,/renderDryCompareExportScope\('blocked'\)/);
});
