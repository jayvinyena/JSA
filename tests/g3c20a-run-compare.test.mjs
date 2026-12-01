/** BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | Read-only local Dry Run aggregate compare */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),server=read('src/server.mts');
const start=js.indexOf('function compareCompletedDryRuns('),end=js.indexOf('function renderDryRunCompareOptions(){',start);
assert.ok(start>0&&end>start);
const context={};vm.runInNewContext(js.slice(start,end)+';this.compare=compareCompletedDryRuns;',context);
const compare=context.compare;
const make=(id,opts={})=>({id,profileId:'project-demo',status:'SUCCESS',stage:'COMPLETE',runKind:'BASE_RULE_EVAL',ruleName:'기본 제공 룰 평가',issueLimit:1000,truncated:false,enabledRules:['RULE-001','RULE-002'],issueCount:100,workCount:100,evaluatedCount:100,proposedCount:10,skippedCount:90,...opts});
test('A1 same project and compatible completed Run show signed aggregate deltas without writes',()=>{
 const out=compare(make('old'),make('new',{issueCount:115,proposedCount:8,skippedCount:107}));
 assert.equal(out.ok,true);assert.equal(out.metrics.find(x=>x.label==='조회 일감').delta,15);assert.equal(out.metrics.find(x=>x.label==='변경 후보').delta,-2);
 assert.match(out.note,/실제 Jira 변경은 0건/);assert.match(out.note,/같다는 보장은 없으며/);
});
test('A2 same Run, cross project, incomplete, truncated, changed limit and rule are rejected',()=>{
 const bad=[
  [make('old'),make('old')],
  [make('old'),make('new',{profileId:'different'})],
  [make('old'),make('new',{status:'PAUSED'})],
  [make('old'),make('new',{truncated:true})],
  [make('old'),make('new',{issueLimit:3000})],
  [make('old'),make('new',{ruleName:'other'})],
  [make('old'),make('new',{runKind:'RULE_EVAL'})],
  [make('old'),make('new',{enabledRules:['RULE-001']})]
 ];
 for(const [a,b] of bad){const out=compare(a,b);assert.equal(out.ok,false,JSON.stringify(b));assert.ok(out.reason);}
});
test('A3 scope-only comparison excludes undefined evaluation metrics',()=>{
 const out=compare(make('old',{runKind:'SCOPE_ONLY',ruleName:'',enabledRules:[]}),make('new',{runKind:'SCOPE_ONLY',ruleName:'',enabledRules:[],issueCount:55}));
 assert.equal(out.ok,true);assert.equal(out.metrics.length,2);
});
test('A4 only uses existing GET runs metadata, controls are scoped, accessible, and no production writes',()=>{
 for(const id of ['dry-compare-before','dry-compare-after','dry-compare-action','dry-compare-result'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/aria-labelledby="dry-compare-title"/);assert.match(html,/role="status" aria-live="polite"/);
 assert.match(js,/renderDryRunCompareOptions\(\);/);
 assert.match(js,/profileId===state\.selectedId/);
 assert.match(js,/\$\('dry-compare-action'\)\.addEventListener\('click',renderDryRunComparison\)/);
 assert.match(css,/\.dry-compare-controls/);
 const only=js.slice(start,js.indexOf("async function loadRuns(){",start));
 assert.doesNotMatch(only,/api\(|fetch\(|\/api\/production\/execute|\.post\(/);
 assert.match(server,/productionWritesEnabled:false/);assert.match(server,/writeJson\(res,403/);
});
