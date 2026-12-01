/** BUILD_MARKER: JSA_LOCAL_G3C16B_V1_5_25_20261109 | safe review and typography */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareReviewInput} from '../dist/execution-review.mjs';
const source=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('review-only ledger keeps Jira production writes disabled',()=>{
 const server=source('src/server.mts');
 const store=source('src/store.mts');
 assert.match(server,/\/api\/production\/execute/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(server,/db\.prepareExecutionReview\(reviewInput\)/);
 assert.match(store,/status='SUPERSEDED'/);
 assert.match(store,/status='PREPARED_REVIEW_ONLY'/);
 assert.match(store,/productionWritesEnabled:false/);
 assert.doesNotMatch(source('public/app.js'),/fetch\([^\n]*\/api\/production\/execute/);
});
test('review plan hash is deterministic and restricted by gate',()=>{
 const p={id:'profile-1',name:'Test',jiraBaseUrl:'https://unit.atlassian.net',projectKey:'DEMO'};
 const plan={runId:'r-1',gate:'G3C16_SIMULATION_READY',candidateFingerprint:'a'.repeat(64),commands:[{ordinal:1,issueKey:'DEMO-10',actionType:'SET_DUE_DATE',field:'dueDate',before:'',after:'2026-11-10'}]};
 const sim={gate:'G3C16_SIMULATION_PASS',applied:1,blocked:0};
 const a=prepareReviewInput(p,plan,sim);
 const b=prepareReviewInput(p,plan,sim);
 assert.equal(a.planHash,b.planHash);
 assert.match(a.planHash,/^[a-f0-9]{64}$/);
 assert.equal(a.commands.length,1);
 assert.equal(prepareReviewInput(p,plan,{...sim,gate:'G3C16_SIMULATION_BLOCKED'}),null);
 assert.equal(prepareReviewInput(p,{...plan,commands:[]},sim),null);
});
test('one consistent localized typography system keeps dense tables readable',()=>{
 const css=source('public/app.css');
 assert.match(css,/JSA_LOCAL_G3C16B_TYPOGRAPHY_V1_5_25_20261109/);
 assert.match(css,/--jsa-font-ui:/);
 assert.match(css,/--jsa-type-body:14px/);
 assert.match(css,/--jsa-type-table:13px/);
 assert.match(css,/--jsa-type-page:24px/);
 assert.match(css,/--jsa-type-meta:12px/);
 assert.doesNotMatch(css,/https:\/\/fonts\./);
});
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
test('read-only review ledger supersedes prior record, cancels and survives restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c16b-ledger-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 let db=new Store(dir);
 const profile=db.getProfile(DEMO_ID);
 const run=db.createDryRun(profile,100,undefined,{rules:profile.enabledRules,filters:{},scopeNote:'Review ledger test'});
 let state;
 for(let i=0;i<16;i++){
   state=await advanceDryRun(db,{},run.id);
   if(state.status==='SUCCESS')break;
 }
 assert.equal(state.status,'SUCCESS');
 const input={runId:run.id,profileId:profile.id,projectKey:profile.projectKey,
   jiraSite:profile.jiraBaseUrl,candidateFingerprint:'a'.repeat(64),planHash:'b'.repeat(64),
   commands:[{ordinal:1,issueKey:'DEMO-101',actionType:'SET_DUE_DATE',field:'dueDate',before:'',after:'2026-11-09'}]};
 const r1=db.prepareExecutionReview(input);
 assert.equal(r1.status,'PREPARED_REVIEW_ONLY');assert.equal(r1.productionWritesEnabled,false);
 const r2=db.prepareExecutionReview(input);
 assert.equal(db.getLatestExecutionReview(run.id).id,r2.id);
 assert.notEqual(r1.id,r2.id);
 assert.equal(db.cancelExecutionReview(run.id,r2.id),true);
 assert.equal(db.getLatestExecutionReview(run.id).status,'CANCELLED');
 assert.equal(db.cancelExecutionReview(run.id,r2.id),false);
 assert.throws(()=>db.prepareExecutionReview({...input,planHash:'not-sha'}),/지문/);
 db.close();db=new Store(dir);
 assert.equal(db.getLatestExecutionReview(run.id).status,'CANCELLED');
 db.close();
});
