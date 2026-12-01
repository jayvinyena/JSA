/** BUILD_MARKER: JSA_LOCAL_G3C16H1_V1_5_24_20261109 | Focused Dry Run workflow and global outcome pagination */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
test('three-state Dry Run and separated history expose one clear primary action',()=>{
 for(const id of ['dry-workflow-screen','dry-history-screen','dry-create','dry-new-run','dry-history-back','dry-open-check'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const phase of ['prepare','execute','review'])assert.match(html,new RegExp('data-flow-step="'+phase+'"'));
 assert.match(html,/id="dry-create" type="button">Dry Run 실행/);
 assert.match(js,/await advanceSelected\(true\)/);
 assert.match(js,/function renderDryFlow\(/);
 assert.match(js,/function chooseDryRun\(runId\)/);
 assert.match(css,/data-flow-phase="execute"/);
 assert.match(css,/data-flow-phase="review"/);
 assert.match(html,/id="dry-history-filter"/);
 assert.match(html,/value="COMPLETE"/);
});
test('read-only candidate filter is applied before global paging, not after a random page of SKIPs',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c16h1-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=new Store(dir);t.after(()=>db.close());
 const profile=db.getProfile(DEMO_ID);
 const baseline={rules:profile.enabledRules,filters:{},scopeNote:'G3C16H1 demo read only'};
 const run=db.createDryRun(profile,100,undefined,baseline);
 let result;
 for(let i=0;i<15;i++){
  result=await advanceDryRun(db,{},run.id);
  if(result.status==='SUCCESS')break;
 }
 assert.equal(result.status,'SUCCESS');
 const all=db.getRunDetails(run.id,200,0,'ALL');
 const proposed=db.getRunDetails(run.id,200,0,'PROPOSED');
 const skipped=db.getRunDetails(run.id,200,0,'SKIP');
 assert.ok(proposed.evaluationTotal>0);
 assert.equal(all.evaluationTotal,proposed.evaluationTotal+skipped.evaluationTotal);
 assert.equal(proposed.evaluationTotal,result.proposedCount);
 assert.ok(proposed.evaluations.every(x=>x.outcome==='PROPOSED'));
 assert.ok(skipped.evaluations.every(x=>x.outcome==='SKIP'));
 const first=db.getRunDetails(run.id,1,0,'PROPOSED');
 assert.equal(first.evaluations.length,1);
 assert.equal(first.evaluations[0].outcome,'PROPOSED');
 assert.equal(first.evaluationTotal,proposed.evaluationTotal);
 assert.deepEqual(db.getRunDetails(run.id,200,0,'ALL').evaluations,all.evaluations);
});
test('no client or server production-write activation in focused workflow',()=>{
 const server=readFileSync(new URL('src/server.mts',root),'utf8');
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/G3-C16C 모의 승인과 무관하게 Jira Production Write는 차단/);
 assert.doesNotMatch(js,/fetch\(['"]\/rest\/api\/3\/issue/);
 assert.match(html,/실제 변경 0건/);
});
