/** UX-R3 | Completed-run compare handoff and operations return, read-only by construction. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=get('public/app.js'),html=get('public/index.html'),css=get('public/app.css'),domain=get('src/domain.mts'),server=get('src/server.mts');
const slice=(a,b)=>{const x=js.indexOf(a),y=js.indexOf(b,x+1);assert.ok(x>=0&&y>x);return js.slice(x,y);};
const base=(id,when,extra={})=>({id,profileId:'P1',createdAt:when,status:'SUCCESS',stage:'COMPLETE',runKind:'BASE_RULE_EVAL',ruleName:'',issueLimit:1000,enabledRules:['RULE-001'],truncated:false,issueCount:8,workCount:8,evaluatedCount:8,proposedCount:2,skippedCount:6,...extra});
const runs=[base('older','2026-11-18T08:00:00Z'),base('newer','2026-11-20T08:00:00Z'),base('incompatible','2026-11-19T08:00:00Z',{issueLimit:3000}),base('future','2026-11-23T08:00:00Z'),base('foreign','2026-11-19T08:00:00Z',{profileId:'P2'})];
const planSrc=slice('function compareCompletedDryRuns(before,after){','function resetDryRunCandidateDetails(){')+'\n'+slice('function planUxr3RunComparison(runs,profileId,targetId){','function renderDryRunCompareOptions(){');
const ctx={Date,JSON,Number};vm.runInNewContext(planSrc+';this.plan=planUxr3RunComparison',ctx);
test('UX-R3 chooses nearest older compatible Run without comparing automatically',()=>{
 const p=ctx.plan(runs,'P1','newer');assert.equal(p.ok,true);assert.equal(p.beforeId,'older');assert.equal(p.afterId,'newer');
 assert.equal(p.suggested,true);
});
test('UX-R3 no compatible earlier Run is explicit; no auto-inference from future or foreign runs',()=>{
 const only=runs.filter(x=>x.id!=='older');const p=ctx.plan(only,'P1','newer');
 assert.equal(p.ok,true);assert.equal(p.beforeId,'');assert.equal(p.suggested,false);
 assert.equal(ctx.plan(runs,'P1','foreign').ok,false);
 assert.equal(ctx.plan(runs,'P1','not-present').ok,false);
 assert.equal(ctx.plan([...runs,base('paused','2026-11-24T00:00:00Z',{status:'PAUSED'})],'P1','paused').ok,false);
});
test('UX-R3 source validation prevents cross-project or incomplete Run routing and no write API is called',()=>{
 const code=slice('function openUxr3Comparison(runId,source){',"for(const button of document.querySelectorAll('[data-uxr1-action]'))");
 const state={selectedId:'P1',activeTab:'operations',dryViewMode:'workflow',uxr2DryLocation:'prepare',runs:[],busy:false,runCreatePending:false};
 const logs=[];const context={state,notify:m=>logs.push('blocked:'+m),selectTab:tab=>{logs.push('tab:'+tab);state.activeTab=tab;},renderDryFlow:()=>logs.push('flow'),requestAnimationFrame:fn=>fn(),$:()=>({focus(){},scrollIntoView(){}})};
 vm.runInNewContext('let uxr3PendingCompare=null;\n'+code+'\nthis.open=openUxr3Comparison;this.pending=()=>uxr3PendingCompare;',context);
 context.open('foreign',runs[4]);assert.equal(context.pending(),null);assert.equal(state.activeTab,'operations');
 context.open('incomplete',base('incomplete','2026-11-21T00:00:00Z',{stage:'EVALUATE'}));assert.equal(context.pending(),null);
 context.open('newer',runs[1]);assert.equal(state.activeTab,'dryrun');assert.equal(context.pending().runId,'newer');assert.equal(state.dryViewMode,'history');assert.equal(state.uxr2DryLocation,'compare');
 assert.doesNotMatch(code,/\bapi\(|\bfetch\(|\bPOST\b|createDryRun|advanceSelected|exportDryRunCandidateCsv/);
});
test('UX-R3 navigation and actions exist once, preserve data stores and Jira write guard',()=>{
 for(const id of ['uxr3-compare-selected','uxr3-operations-shortcut'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(js,/uxr3PendingCompare=null;hideUxr2Handoff\(\);captureDryContext\(\);/);
 assert.match(js,/renderDryRunCompareOptions\(\)/);
 assert.match(js,/const pending=uxr3PendingCompare;/);
 assert.match(css,/\.uxr3-review-actions/);
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
