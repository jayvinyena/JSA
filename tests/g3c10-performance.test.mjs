/** BUILD_MARKER: JSA_LOCAL_G3C10_V1_5_12_20261106 | deterministic bounded fast paths, no Jira writes */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {validateProfile} from '../dist/domain.mjs';

const input={name:'Perf Fixture',projectKey:'ABC',jiraBaseUrl:'https://demo.atlassian.net',sourceMode:'JIRA',
 extraJql:'',targetMilestone:'',allowedEditorEmails:[],allowedEditorDisplayNames:[],
 enabledRules:['RULE-002'],doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold']};
const makeIssue=(number)=>({key:`ABC-${number}`,jiraId:String(number+1000),summary:`Fixture ${number}`,
 issueType:'Task',status:'In Progress',parentKey:'',components:[],versions:[],startDate:'',dueDate:'',updated:''});
const issues=Array.from({length:201},(_,index)=>makeIssue(index+1));
const hydrated=row=>({...row,dateHistoryComplete:true,latestDateEditors:{},allowedEditorAccountIds:[],firstProgressTransitionDate:'2026-10-01'});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const env=t=>{const dir=mkdtempSync(join(tmpdir(),'jsa-g3c10-'));t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const db=new Store(dir);t.after(()=>db.close());
 const p=db.createProfile(validateProfile(input));const run=db.createDryRun(p,300,undefined,{rules:['RULE-002'],filters:{},scopeNote:'performance'});
 return {db,p,run};};

async function prepareEvaluation(db,run,calls){
 const jira={
   fetchIssuePage:async(_p,token,_size,whole)=>{const offset=token?Number(token):0;const part=issues.slice(offset,offset+100);
     const next=offset+part.length<issues.length?String(offset+part.length):null;
     return {issues:part,nextPageToken:next,isLast:!next};},
   fetchAuditedIssues:async(_p,rows)=>{calls.push(rows.length);return rows.map(hydrated);},
   getAvailableTransitions:async()=>[]
 };
 for(let i=0;i<30;i++){const before=db.getRun(run.id);if(before.stage==='EVALUATE')return jira;
   await advanceDryRun(db,jira,run.id);
 }
 throw new Error('Could not reach EVALUATE');
}

test('G3-C10 completes 201 full changelogs in [50,50,50,50,1] checkpoint batches',async t=>{
 const {db,run}=env(t);const batches=[];const jira=await prepareEvaluation(db,run,batches);
 assert.deepEqual(batches,[50,50,50,50,1]);
 assert.equal(db.getRun(run.id).auditCount,201);
 assert.equal(db.getRun(run.id).contextCount,201);
 for(let i=0;i<10&&db.getRun(run.id).status!=='SUCCESS';i++)await advanceDryRun(db,jira,run.id);
 assert.equal(db.getRun(run.id).status,'SUCCESS');
 assert.equal(db.getRun(run.id).evaluatedCount,201);
 assert.equal(db.baselineEvaluationCache,null);
});

test('G3-C10 run-wide baseline result is reused across evaluation checkpoints',async t=>{
 const {db,run}=env(t);const jira=await prepareEvaluation(db,run,[]);
 await advanceDryRun(db,jira,run.id);
 const cache=db.baselineEvaluationCache;
 assert.ok(cache?.results);assert.equal(cache.runId,run.id);
 assert.equal(db.getRun(run.id).evaluatedCount,100);
 await advanceDryRun(db,jira,run.id);
 assert.strictEqual(db.baselineEvaluationCache,cache);
 assert.equal(db.getRun(run.id).evaluatedCount,200);
 await advanceDryRun(db,jira,run.id);
 assert.equal(db.getRun(run.id).evaluatedCount,201);
 assert.equal(db.getRun(run.id).stage,'VERIFY');
 assert.equal(db.baselineEvaluationCache,null);
 await advanceDryRun(db,jira,run.id);
 assert.equal(db.getRun(run.id).status,'SUCCESS');
});

test('G3-C10 cache is disposable: restart resumes SQLite checkpoint without stale state',async t=>{
 const {db,run}=env(t);const jira=await prepareEvaluation(db,run,[]);
 await advanceDryRun(db,jira,run.id);
 assert.equal(db.getRun(run.id).evaluatedCount,100);
 const recovered=new Store(join(db.dbFile,'..'));
 t.after(()=>recovered.close());
 assert.equal(recovered.baselineEvaluationCache,null);
 for(let i=0;i<10&&recovered.getRun(run.id).status!=='SUCCESS';i++)await advanceDryRun(recovered,jira,run.id);
 const end=recovered.getRun(run.id);
 assert.equal(end.status,'SUCCESS');assert.equal(end.evaluatedCount,201);
 assert.equal(recovered.db.prepare('SELECT COUNT(*) as n FROM rule_eval_ledger WHERE run_id=?').get(run.id).n,201);
});

test('G3-C10 transition checks use at most 3 concurrent reads, preserve order and commit once',async t=>{
 const {db,run}=env(t);
 // Set up exact VERIFY candidates without touching a live Jira system.
 db.db.prepare("UPDATE automation_runs SET stage='VERIFY',status='PAUSED' WHERE id=?").run(run.id);
 for(let i=1;i<=7;i++){
  db.db.prepare(`INSERT INTO rule_eval_ledger(run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason) VALUES(?,?,0,'RULE-001 · status','TRANSITION_STATUS','status','In Progress','Done','PROPOSED','CANDIDATE','mock')`).run(run.id,`ABC-${i}`);
 }
 let active=0,peak=0;
 const jira={getAvailableTransitions:async (_p,key)=>{
  active++;peak=Math.max(peak,active);await wait(key==='ABC-1'?22:10);active--;
  return [{id:'31',targetStatus:'Done',requiredFields:[]}];
 }};
 const final=await advanceDryRun(db,jira,run.id);
 assert.equal(peak,3);assert.equal(active,0);
 assert.equal(final.transitionCheckedCount,7);
 assert.equal(final.transitionBlockedCount,7); // Without a complete child context, parent-Done candidates are safely blocked
 assert.equal(final.status,'SUCCESS');
 const rows=db.db.prepare('SELECT issue_key,code FROM rule_eval_ledger WHERE run_id=? ORDER BY issue_key').all(run.id);
 assert.deepEqual(rows.map(r=>r.issue_key),Array.from({length:7},(_,i)=>`ABC-${i+1}`));
 assert.ok(rows.every(r=>r.code==='DEPENDENT_TRANSITION_BLOCKED'));
});

test('G3-C10 transition read failure keeps checkpoint unchanged and recoverable',async t=>{
 const {db,run}=env(t);
 db.db.prepare("UPDATE automation_runs SET stage='VERIFY',status='PAUSED' WHERE id=?").run(run.id);
 for(let i=1;i<=3;i++)db.db.prepare(`INSERT INTO rule_eval_ledger(run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason) VALUES(?,?,0,'RULE-001 · status','TRANSITION_STATUS','status','In Progress','Done','PROPOSED','CANDIDATE','mock')`).run(run.id,`ABC-${i}`);
 const bad={getAvailableTransitions:async(_p,key)=>{await wait(5);if(key==='ABC-2')throw new Error('Jira 503');return [{id:'1',targetStatus:'Done',requiredFields:[]}];}};
 await assert.rejects(advanceDryRun(db,bad,run.id),/Jira 503/);
 assert.equal(db.getRun(run.id).transitionCheckedCount,0);
 assert.equal(db.getRun(run.id).status,'PAUSED');
 const values=db.db.prepare('SELECT DISTINCT code FROM rule_eval_ledger WHERE run_id=?').all(run.id);
 assert.deepEqual(values.map(v=>v.code),['CANDIDATE']);
 const good={getAvailableTransitions:async()=>[{id:'1',targetStatus:'Done',requiredFields:[]}]};
 const end=await advanceDryRun(db,good,run.id);
 assert.equal(end.status,'SUCCESS');assert.equal(end.transitionCheckedCount,3);
});
