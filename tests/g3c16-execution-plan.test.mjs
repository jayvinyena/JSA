/** BUILD_MARKER: JSA_LOCAL_G3C16H1_V1_5_24_20261109 | mock-only write plan, no Jira mutation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildExecutionPlan,simulateExecutionPlan} from '../dist/execution-plan.mjs';
const profile={projectKey:'DEMO',startDateField:'customfield_10015',dueDateField:'duedate'};
const precheck={gate:'G3C14_REVIEW_CANDIDATE',blockers:0,runId:'run-demo',candidateFingerprint:'abc'};
const recheck={gate:'G3C15_FIELD_MATCH_REVIEW_ONLY',matched:1,comparedCount:1};
const candidate=(actionType,field,before,after,extra={})=>({issueKey:'DEMO-100',actionIndex:1,ruleName:'RULE-002',actionType,field,before,after,outcome:'PROPOSED',code:'CANDIDATE',...extra});
const issue=(ext={})=>({key:'DEMO-100',summary:'',issueType:'Task',status:'In Progress',startDate:'',dueDate:'',components:['Managing'],versions:[],parentKey:'',updated:'',...ext});
const build=(c,opts={})=>buildExecutionPlan(profile,opts.precheck||precheck,opts.recheck||recheck,c);
test('single date candidate maps to a bounded Jira v3 PUT draft, no actual write',()=>{
 const p=build([candidate('SET_START_DATE','startDate','','2026-11-12')]);
 assert.equal(p.gate,'G3C16_SIMULATION_READY');assert.equal(p.productionWritesEnabled,false);assert.equal(p.approvalGranted,false);
 assert.deepEqual(p.commands[0].body,{fields:{customfield_10015:'2026-11-12'}});
 assert.equal(p.commands[0].endpoint,'/rest/api/3/issue/DEMO-100');
 const r=simulateExecutionPlan(p,[issue()]);assert.equal(r.gate,'G3C16_SIMULATION_PASS');assert.equal(r.applied,1);
});
test('due date candidate draft uses the configured field',()=>{
 const p=build([candidate('SET_DUE_DATE','dueDate','','2026-11-15')]);
 assert.deepEqual(p.commands[0].body,{fields:{duedate:'2026-11-15'}});
});
test('status transition requires live transition id, not status PUT',()=>{
 const p=build([candidate('TRANSITION_STATUS','status','In Progress','Done')]);
 assert.equal(p.commands[0].method,'POST');assert.equal(p.commands[0].resolve,'TRANSITION_ID');
 assert.match(p.commands[0].endpoint,/\/transitions$/);assert.equal(p.commands[0].body,null);
 assert.equal(simulateExecutionPlan(p,[issue()]).gate,'G3C16_SIMULATION_PASS');
});
test('date range becomes one PUT with two field values',()=>{
 const p=build([candidate('SET_COMPLETED_DATE_RANGE','startDate,dueDate','— / —','2026-11-11 / 2026-11-11')]);
 assert.deepEqual(p.commands[0].body,{fields:{customfield_10015:'2026-11-11',duedate:'2026-11-11'}});
 assert.equal(simulateExecutionPlan(p,[issue()]).gate,'G3C16_SIMULATION_PASS');
});
test('component patch requires live component IDs, add-only cannot delete existing names',()=>{
 const p=build([candidate('ADD_COMPONENTS','components','Managing','FX, Managing')]);
 assert.equal(p.commands[0].resolve,'COMPONENT_IDS');assert.equal(p.commands[0].body,null);
 assert.equal(simulateExecutionPlan(p,[issue()]).gate,'G3C16_SIMULATION_PASS');
 const blocked=build([candidate('ADD_COMPONENTS','components','Managing, UI','FX')]);
 assert.equal(blocked.gate,'G3C16_PLAN_BLOCKED');assert.match(blocked.blockers.join(''),/삭제 위험/);
});
test('precheck blocked or current values changed: no commands are produced',()=>{
 const c=[candidate('SET_DUE_DATE','dueDate','','2026-11-15')];
 const p=build(c,{precheck:{...precheck,gate:'G3C14_INPUT_BLOCKED'}});
 const q=build(c,{recheck:{...recheck,gate:'G3C15_CURRENT_VALUE_BLOCKED',matched:0}});
 assert.equal(p.commands.length,0);assert.equal(q.commands.length,0);
 assert.equal(simulateExecutionPlan(p,[issue()]).gate,'G3C16_SIMULATION_BLOCKED');
});
test('unknown action contract, cross project and duplicate action index are blocked',()=>{
 const c=candidate('DELETE_ISSUE','delete','A','B');
 assert.equal(build([c]).gate,'G3C16_PLAN_BLOCKED');
 assert.equal(build([candidate('SET_DUE_DATE','dueDate','','2026-11-15',{issueKey:'OTHER-100'})]).gate,'G3C16_PLAN_BLOCKED');
 const dup=[candidate('SET_DUE_DATE','dueDate','','2026-11-15'),candidate('SET_START_DATE','startDate','','2026-11-15')];
 const p=build(dup,{recheck:{...recheck,matched:2,comparedCount:2}});
 assert.equal(p.gate,'G3C16_PLAN_BLOCKED');assert.match(p.blockers.join(''),/작업 순서 중복/);
});
test('simulation halts on concurrent changes or missing issues',()=>{
 const p=build([candidate('SET_DUE_DATE','dueDate','','2026-11-15')]);
 const drift=simulateExecutionPlan(p,[issue({dueDate:'2026-11-14'})]);
 assert.equal(drift.gate,'G3C16_SIMULATION_BLOCKED');assert.equal(drift.applied,0);
 assert.equal(simulateExecutionPlan(p,[]).gate,'G3C16_SIMULATION_BLOCKED');
});
test('plan preserves deterministic candidate ordering and fingerprint',()=>{
 const cs=[candidate('SET_DUE_DATE','dueDate','','2026-11-15',{issueKey:'DEMO-200',actionIndex:5}),candidate('SET_START_DATE','startDate','','2026-11-10',{issueKey:'DEMO-100',actionIndex:2})];
 const p=build(cs,{recheck:{...recheck,matched:2,comparedCount:2}});
 assert.deepEqual(p.commands.map(x=>x.issueKey),['DEMO-100','DEMO-200']);assert.equal(p.candidateFingerprint,'abc');
});
test('production endpoint remains hard-blocked and UI reuses existing recheck button',()=>{
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(server,/\/api\/production\/execute/);assert.match(server,/writeJson\(res,403/);
 assert.match(server,/simulateExecutionPlan\(executionPlan,current\)/);
 assert.match(app,/G3-C16 실행 계획/);
 assert.doesNotMatch(app,/\/api\/production\/execute/);
});
