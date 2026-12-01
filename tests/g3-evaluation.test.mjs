/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | G3 deterministic rule eval + durable resume */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../dist/store.mjs';import {advanceDryRun} from '../dist/dry-run.mjs';
import {evaluateIssue} from '../dist/evaluation.mjs';import {DEMO_ID,DEMO_ISSUES} from '../dist/demo.mjs';
import {validateComposedRule} from '../dist/composed-rules.mjs';import {validateProfile} from '../dist/domain.mjs';
function temp(t){const dir=mkdtempSync(join(tmpdir(),'jsa-g3-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
const rule=(id=DEMO_ID)=>validateComposedRule({profileId:id,name:'완료 검수',trigger:'MANUAL',match:'ALL',
  conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'},{type:'SET_FIELD',field:'priority',value:'High'}]});
test('G3: deterministic candidates, no-ops, empty source and no-match are explicit SKIP reasons',()=>{
 const a=rule();const issue=DEMO_ISSUES.find(i=>i.key==='DEMO-104');
 const result=evaluateIssue(a,issue,'2026-11-05');
 assert.equal(result.matched,true);assert.equal(result.proposedCount,1);assert.equal(result.skippedCount,1);
 assert.deepEqual(result.rows.map(x=>x.code),['CANDIDATE','NO_CHANGE']);
 assert.equal(evaluateIssue(a,DEMO_ISSUES[0],'2026-11-05').rows[0].code,'CONDITION_NOT_MATCHED');
 const copied=validateComposedRule({...a,actions:[{type:'COPY_FIELD',field:'dueDate',fromField:'startDate'}]});
 assert.equal(evaluateIssue(copied,DEMO_ISSUES.find(i=>i.key==='DEMO-102'),'2026-11-05').rows[0].code,'SOURCE_EMPTY');
 assert.throws(()=>evaluateIssue(a,issue,'2026-13-05'),/기준일/);
});
test('G3: demo rule evaluation is resumable, immutable after rule edit, durable SQLite and never invokes Jira',async(t)=>{
 const dir=temp(t);let db=new Store(dir),profile=db.getProfile(DEMO_ID);
 const saved=db.createComposedDraft(rule());const run=db.createDryRun(profile,100,{rule:saved,id:saved.id,referenceDate:'2026-11-05'});
 db.updateComposedDraft(saved.id,validateComposedRule({...rule(),name:'바뀐 규칙',actions:[{type:'ADD_LABEL',value:'changed'}]}));
 const jira={fetchIssuePage:async()=>{throw Error('demo must not call Jira');}};
 let state=await advanceDryRun(db,jira,run.id);assert.equal(state.stage,'LEDGER');assert.equal(state.issueCount,8);
 state=await advanceDryRun(db,jira,run.id);assert.equal(state.stage,'EVALUATE');
 db.close();db=new Store(dir);state=db.getRun(run.id);assert.equal(state.stage,'EVALUATE');assert.equal(state.ruleName,'완료 검수');
 state=await advanceDryRun(db,jira,run.id);assert.equal(state.status,'SUCCESS');assert.equal(state.evaluatedCount,8);
 assert.equal(state.matchedCount,3);assert.equal(state.proposedCount,5);assert.equal(state.skippedCount,6);
 const details=db.getRunDetails(run.id,100);assert.equal(details.predictedActionCount,5);
 assert.ok(details.evaluations.some(e=>e.outcome==='PROPOSED'));
 assert.ok(details.evaluations.some(e=>e.code==='CONDITION_NOT_MATCHED'));
 assert.ok(details.evaluations.some(e=>e.code==='NO_CHANGE'));
 assert.ok(details.evaluations.every(e=>!String(e.after).includes('changed')));
 assert.equal((await db.listRuns())[0].id,run.id);db.close();
});
test('G3: interrupted evaluation resumes from checkpoint without duplicate results',async(t)=>{
 const db=new Store(temp(t)),profile=db.getProfile(DEMO_ID),saved=db.createComposedDraft(rule());
 const run=db.createDryRun(profile,100,{rule:saved,id:saved.id,referenceDate:'2026-11-05'});
 let s=await advanceDryRun(db,{},run.id);s=await advanceDryRun(db,{},run.id);
 // Force a multi-part evaluation with one issue per durable transaction.
 db.claimRun(run.id);db.commitEvaluationBatch(run.id,1);s=db.finishStep(run.id);
 assert.equal(s.stage,'EVALUATE');assert.equal(s.evaluatedCount,1);
 db.close();const reopened=new Store(db.dbFile.slice(0,-'/automation.sqlite'.length));
 s=reopened.getRun(run.id);assert.equal(s.evaluatedCount,1);s=await advanceDryRun(reopened,{},run.id);
 assert.equal(s.status,'SUCCESS');assert.equal(s.evaluatedCount,8);
 const rows=reopened.getRunDetails(run.id).evaluations;
 assert.equal(rows.filter(x=>x.issueKey==='DEMO-101').length,1);
 reopened.close();
});
test('G3: Jira snapshot evaluation uses frozen profile and is read-only',async(t)=>{
 const db=new Store(temp(t));const input={sourceMode:'JIRA',name:'Alpha',jiraBaseUrl:'https://example.atlassian.net',projectKey:'ABC',extraJql:'',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:['완료'],progressStatuses:['진행 중'],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:[]};
 const profile=db.createProfile(validateProfile(input));const saved=db.createComposedDraft(rule(profile.id));
 const run=db.createDryRun(profile,20,{rule:saved,id:saved.id,referenceDate:'2026-11-05'});
 db.updateProfile(profile.id,validateProfile({...input,projectKey:'ZZZ',name:'Other'}));
 const apiCalls=[];const jira={fetchIssuePage:async(p,token)=>{
  apiCalls.push([p.projectKey,token]);
  return {issues:[{...DEMO_ISSUES[1],key:'ABC-10'}],nextPageToken:null,isLast:true};
 }};
 let s=await advanceDryRun(db,jira,run.id);assert.equal(s.stage,'LEDGER');
 s=await advanceDryRun(db,jira,run.id);s=await advanceDryRun(db,jira,run.id);
 assert.deepEqual(apiCalls,[['ABC',null]]);assert.equal(s.proposedCount,2);
 assert.equal(s.profileName,'Alpha');assert.equal(s.status,'SUCCESS');db.close();
});
test('G3: component and milestone exact-match evaluate list membership rather than joined strings',()=>{
 const issue={...DEMO_ISSUES[0],components:['UI','FX'],versions:['M4','M5']};
 const r=validateComposedRule({...rule(),conditions:[{field:'component',operator:'is',value:'UI'},{field:'milestone',operator:'is',value:'M5'}]});
 assert.equal(evaluateIssue(r,issue,'2026-11-05').matched,true);
});
