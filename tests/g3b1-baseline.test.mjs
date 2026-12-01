/** BUILD_MARKER: JSA_LOCAL_G4A2_V1_4_1_20261105 | baseline rules, guards, resume, no Jira writes */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../dist/store.mjs';import {advanceDryRun} from '../dist/dry-run.mjs';
import {DEMO_ID,DEMO_ISSUES} from '../dist/demo.mjs';import {evaluateBaseline} from '../dist/baseline-evaluation.mjs';
import {validateRuleDraft} from '../dist/rule-drafts.mjs';
const mk=t=>{const dir=mkdtempSync(join(tmpdir(),'jsa-g3b1-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;};
function snapshot(profile,filters={}){return {rules:profile.enabledRules,filters,scopeNote:'read-only'};}
function rowsFor(rows,k,r){return rows.get(k).find(x=>x.ruleName.startsWith(r));}
test('G3-B1: canonical rules are preserved and demo hierarchy status/component preview works',t=>{
 const db=new Store(mk(t)),profile=db.getProfile(DEMO_ID);
 const rows=evaluateBaseline(profile,DEMO_ISSUES,snapshot(profile),{truncated:false});
 assert.equal(rowsFor(rows,'DEMO-101','RULE-004').outcome,'PROPOSED');
 assert.match(rowsFor(rows,'DEMO-101','RULE-004').after,/UI/);assert.match(rowsFor(rows,'DEMO-101','RULE-004').after,/Animation/);
 assert.equal(rowsFor(rows,'DEMO-103','RULE-001').after,'Done');
 assert.equal(rowsFor(rows,'DEMO-101','RULE-001').after,'Done');
 assert.equal(rowsFor(rows,'DEMO-102','RULE-006').outcome,'PROPOSED');
 assert.equal(rowsFor(rows,'DEMO-102','RULE-006').after,'2026-11-03 / 2026-11-03');
 assert.equal(rowsFor(rows,'DEMO-102','RULE-002').outcome,'SKIP');
 assert.equal(rowsFor(rows,'DEMO-104','RULE-006').after,'2026-11-02');
 assert.equal(rowsFor(rows,'DEMO-101','RULE-003').after,'2026-11-03');
 assert.equal([...rows.values()].flat().filter(x=>x.outcome==='PROPOSED').length>0,true);
 db.close();
});
test('G3-B1: incomplete hierarchy never produces guessed status/component parent changes',t=>{
 const db=new Store(mk(t)),profile=db.getProfile(DEMO_ID);
 const shortened=evaluateBaseline(profile,DEMO_ISSUES.slice(0,3),snapshot(profile),{truncated:true});
 assert.equal(rowsFor(shortened,'DEMO-101','RULE-001').code,'INCOMPLETE_HIERARCHY');
 assert.equal(rowsFor(shortened,'DEMO-101','RULE-004').outcome,'SKIP');
 db.close();
});
test('G3-B1: dates without provenance, or last edited by another person, are protected',t=>{
 const db=new Store(mk(t)),profile=db.getProfile(DEMO_ID);
 const without=DEMO_ISSUES.map(i=>i.key==='DEMO-102'?{...i,dateHistoryComplete:false}:i);
 let rows=evaluateBaseline(profile,without,snapshot(profile),{truncated:false});
 assert.equal(rowsFor(rows,'DEMO-102','RULE-006').code,'DATE_CHANGELOG_NOT_LOADED');
 const outsider=DEMO_ISSUES.map(i=>i.key==='DEMO-102'?{...i,latestDateEditors:{dueDate:{displayName:'다른 사용자'}}}:i);
 rows=evaluateBaseline(profile,outsider,snapshot(profile),{truncated:false});
 assert.equal(rowsFor(rows,'DEMO-102','RULE-006').code,'DATE_MANUAL_EDIT_PROTECTED');
 db.close();
});
test('G3-B1: condition change filters are frozen and can veto a basic rule candidate',t=>{
 const db=new Store(mk(t)),profile=db.getProfile(DEMO_ID);
 const cond=validateRuleDraft({profileId:DEMO_ID,name:'Epic 제외',trigger:'MANUAL',match:'ALL',
   conditions:[{field:'issueType',operator:'is',value:'Task'}],actionRuleId:'RULE-004'});
 const rows=evaluateBaseline(profile,DEMO_ISSUES,snapshot(profile,{'RULE-004':cond}),{truncated:false});
 assert.equal(rowsFor(rows,'DEMO-101','RULE-004').code,'CONDITION_FILTERED');db.close();
});
test('G3-B1: SQLite run, restart, frozen condition drafts and ledger checkpoint',async t=>{
 const dir=mk(t);let db=new Store(dir),profile=db.getProfile(DEMO_ID);
 const input=validateRuleDraft({profileId:DEMO_ID,name:'제한 조건',trigger:'MANUAL',match:'ALL',
  conditions:[{field:'issueType',operator:'is',value:'Task'}],actionRuleId:'RULE-004'});
 const draft=db.createRuleDraft(input),snap={rules:[...profile.enabledRules],filters:db.getBaseRuleFilterSnapshot(DEMO_ID),scopeNote:'demo'};
 const run=db.createDryRun(profile,100,undefined,snap);
 db.updateRuleDraft(draft.id,validateRuleDraft({...input,conditions:[]}));
 const failJira={fetchIssuePage:async()=>{throw Error('DEMO should never call Jira');}};
 let r=await advanceDryRun(db,failJira,run.id);assert.equal(r.stage,'LEDGER');
 r=await advanceDryRun(db,failJira,run.id);assert.equal(r.stage,'EVALUATE');
 db.close();db=new Store(dir);assert.equal(db.getRun(run.id).runKind,'BASE_RULE_EVAL');
 r=await advanceDryRun(db,failJira,run.id);assert.equal(r.status,'SUCCESS');assert.equal(r.evaluatedCount,8);
 const detail=db.getRunDetails(run.id,100);assert.equal(detail.evaluations.length,8*profile.enabledRules.length);
 assert.equal(detail.ruleEvaluation,'BASELINE_RULE_READ_ONLY');assert.ok(detail.reasonCounts.length);
 assert.equal(detail.evaluations.find(x=>x.issueKey==='DEMO-101'&&x.ruleName.startsWith('RULE-004')).code,'CONDITION_FILTERED');
 assert.ok(detail.evaluations.some(x=>x.outcome==='PROPOSED'));
 db.close();
});
test('G3-B1 HTTP: basic rule Dry Run on DEMO, condition-edit draft applied, production write denied',async()=>{
 const {spawn}=await import('node:child_process');const dir=mkdtempSync(join(tmpdir(),'jsa-g3b-http-'));
 const port=31600+Math.floor(Math.random()*900),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_DATA_DIR:dir,JSA_PORT:String(port),JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=async(path)=>fetch(base+path);
 const post=async(path,body={})=>fetch(base+path,{method:'POST',headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:base},body:JSON.stringify(body)});
 try {
  let ready=false;for(let i=0;i<80;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready);
  const created=await post('/api/runs',{profileId:DEMO_ID,baseRules:true,issueLimit:100});assert.equal(created.status,201);
  const run=(await created.json()).run;assert.equal(run.runKind,'BASE_RULE_EVAL');
  let response;for(let i=0;i<6;i++){response=await (await post(`/api/runs/${run.id}/advance`)).json();if(response.run.status==='SUCCESS')break;}
  assert.equal(response.run.status,'SUCCESS');assert.equal(response.run.issueCount,8);assert.ok(response.run.proposedCount>0);
  const detail=await (await get(`/api/runs/${run.id}`)).json();assert.equal(detail.ruleEvaluation,'BASELINE_RULE_READ_ONLY');
  assert.ok(detail.evaluations.some(x=>x.ruleName.startsWith('RULE-001')));
  assert.ok(detail.evaluations.some(x=>x.ruleName.startsWith('RULE-004')));
  assert.equal((await post('/api/apply',{runId:run.id})).status,403);
  const html=await (await get('/')).text();assert.match(html,/기본 RULE-001~006/);assert.match(html,/data-tab="automation"/);assert.match(html,/data-automation-switch="composer"/);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,130));rmSync(dir,{recursive:true,force:true});}
});
