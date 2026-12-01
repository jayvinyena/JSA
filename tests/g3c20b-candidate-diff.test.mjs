/** BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | Read-only candidate diff contract */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {Store} from '../dist/store.mjs';
import {defaultProfileInput,validateProfile} from '../dist/domain.mjs';
import {computeCandidateDeltas,assertCandidateComparisonEligible} from '../dist/run-candidate-diff.mjs';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const row=(issueKey,after,override={})=>({issueKey,actionIndex:0,ruleName:'RULE-001',actionType:'SET_DUE_DATE',field:'dueDate',before:'2026-11-01',after,...override});
const run=(id,overrides={})=>({id,profileId:'p1',projectKey:'DEMO',status:'SUCCESS',stage:'COMPLETE',truncated:false,runKind:'BASE_RULE_EVAL',issueLimit:1000,...overrides});
const profile=()=>({...defaultProfileInput(),id:'p1',projectKey:'DEMO',sourceMode:'DEMO',jiraBaseUrl:'local://demo',enabledRules:['RULE-001']});
test('B1 candidate diff distinguishes new, removed, changed values and unchanged without false item add/delete',()=>{
 const result=computeCandidateDeltas([row('DEMO-1','a'),row('DEMO-2','a'),row('DEMO-3','old'),row('DEMO-4','same')],
  [row('DEMO-1','a'),row('DEMO-3','new'),row('DEMO-4','same'),row('DEMO-5','a')]);
 assert.deepEqual(result.counts,{NEW:1,REMOVED:1,VALUE_CHANGED:1,UNCHANGED:2});
 assert.deepEqual(result.items.map(x=>x.kind),['NEW','REMOVED','VALUE_CHANGED']);
 assert.equal(result.items[0].issueKey,'DEMO-5');assert.equal(result.items[1].issueKey,'DEMO-2');
 assert.equal(result.items[2].previousCandidate,'old');assert.equal(result.items[2].currentCandidate,'new');
 const unchangedTarget=computeCandidateDeltas([row('DEMO-9','same',{before:'one'})],[row('DEMO-9','same',{before:'two'})]);
 assert.equal(unchangedTarget.total,0,'before-only drift is not a candidate-target change');
});
test('B2 incomplete, cross-profile, changed snapshot or scope are blocked',()=>{
 const p=profile();
 const ok=()=>assertCandidateComparisonEligible(run('a'),run('b'),p,p,'frozen','frozen');
 assert.doesNotThrow(ok);
 for(const [a,b,x,y,ruleA,ruleB] of [
  [run('a'),run('a'),p,p,'frozen','frozen'],
  [run('a'),run('b',{profileId:'p2'}),p,p,'frozen','frozen'],
  [run('a'),run('b',{status:'PAUSED'}),p,p,'frozen','frozen'],
  [run('a'),run('b',{truncated:true}),p,p,'frozen','frozen'],
  [run('a'),run('b',{issueLimit:500}),p,p,'frozen','frozen'],
  [run('a'),run('b',{runKind:'SCOPE_ONLY'}),p,p,'frozen','frozen'],
  [run('a'),run('b'),p,{...p,extraJql:'type=Bug'},'frozen','frozen'],
  [run('a'),run('b'),p,p,'frozen','different']
 ])assert.throws(()=>assertCandidateComparisonEligible(a,b,x,y,ruleA,ruleB),/일감별 비교 차단/);
});
test('B3 SQLite reads only PROPOSED rows; count drift fails closed; existing schema preserved',t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c20b-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=new Store(dir);t.after(()=>store.close());
 const p=store.listProfiles().find(x=>x.sourceMode==='DEMO');assert.ok(p,'built-in DEMO profile present');
 const baseline={rules:['RULE-001'],filters:{},scopeNote:'test'};
 const first=store.createDryRun(p,1000,undefined,baseline);
 const db=new DatabaseSync(store.dbFile);t.after(()=>db.close());
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=2 WHERE id=?").run(first.id);
 const second=store.createDryRun(p,1000,undefined,baseline);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=1 WHERE id=?").run(second.id);
 const insert=db.prepare(`INSERT INTO rule_eval_ledger (run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason)
 VALUES (?,?,0,'RULE-001','SET_DUE_DATE','dueDate','old',?,?,'CANDIDATE','Synthetic')`);
 insert.run(first.id,'DEMO-1','new','PROPOSED');insert.run(first.id,'DEMO-2','not-a-candidate','SKIP');
 assert.throws(()=>store.getProposedCandidateRows(first.id),/비교 차단/);
 db.prepare('UPDATE automation_runs SET proposed_count=1 WHERE id=?').run(first.id);
 const old=store.getProposedCandidateRows(first.id);
 assert.equal(old.length,1);assert.equal(old[0].issueKey,'DEMO-1');
 const evidence=store.getCandidateComparisonEvidence(first.id);
 assert.equal(evidence.profile.id,p.id);assert.ok(evidence.ruleSnapshot.includes('RULE-001'));
 assert.throws(()=>store.getProposedCandidateRows(second.id),/비교 차단/); // count drift blocks
});
test('B4 API route remains read-only and UI does not automatically invoke detail requests',()=>{
 const html=read('public/index.html'),js=read('public/app.js'),server=read('src/server.mts');
 for(const id of ['dry-compare-detail-action','dry-compare-detail-kind','dry-compare-detail-status','dry-compare-detail-rows','dry-compare-detail-prev','dry-compare-detail-next'])
  assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);
 assert.match(html,/id="dry-compare-detail-action" disabled/);
 assert.match(js,/dry-compare-detail-action'\)\.addEventListener\('click',loadDryRunCandidateDetails\)/);
 assert.match(js,/dryCompareDetailSequence/);assert.match(js,/profileId!==state\.selectedId/);
 assert.match(server,/pathname==='\/api\/runs\/candidate-diff' && req\.method==='GET'/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js.slice(js.indexOf('async function loadDryRunCandidateDetails'),js.indexOf('const stageLabels=')), /\bPOST\b|\bPUT\b|\bDELETE\b|\/api\/production\/execute/);
});
