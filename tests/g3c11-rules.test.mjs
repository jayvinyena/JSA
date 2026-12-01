/** BUILD_MARKER: JSA_LOCAL_G3C11_V1_5_15_20261109 | operating-rule safety reconciliation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateBaseline} from '../dist/baseline-evaluation.mjs';
import {validateProfile} from '../dist/domain.mjs';

const baseProfile = validateProfile({
  sourceMode:'JIRA',name:'G3C11 test',jiraBaseUrl:'https://example.atlassian.net',projectKey:'ABC',extraJql:'',
  startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'M5',scopeToMilestone:false,
  doneStatuses:['Done','완료'],progressStatuses:['In Progress','진행 중'],excludedStatuses:['Hold','Spec Out'],
  allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001','RULE-002','RULE-003','RULE-004','RULE-005','RULE-006']
});
const issue=(key,{parentKey='',type='Task',status='In Progress',startDate='',dueDate='',components=[],versions=['M5 (Pre-Production)']}={})=>({
  key,summary:key,issueType:type,status,parentKey,startDate,dueDate,components,versions,updated:'',dateHistoryComplete:true,
  latestDateEditors:{},allowedEditorAccountIds:[]
});
const evaluate=(issues,rules,profile=baseProfile)=>evaluateBaseline(profile,issues,
  {rules,filters:{},scopeNote:'g3c11'}, {truncated:false,hierarchyVerified:true});
const row=(result,key,rule)=>{
  const r=result.get(key)?.find(x=>x.ruleName.startsWith(rule));
  assert.ok(r,`${key}/${rule} row missing`);
  return r;
};

test('C11 RULE-001: Hold parent with Done child is protected from completion',()=>{
  const r=evaluate([issue('ABC-10',{status:'Hold'}),issue('ABC-11',{parentKey:'ABC-10',status:'Done'})],['RULE-001']);
  const result=row(r,'ABC-10','RULE-001');
  assert.equal(result.code,'EXCLUDED_PARENT_STATUS');assert.equal(result.outcome,'SKIP');
  assert.match(result.reason,/Hold/);
});

test('C11 RULE-001: Spec Out parent with started child is protected from resuming',()=>{
  const r=evaluate([issue('ABC-10',{status:'Spec Out'}),issue('ABC-11',{parentKey:'ABC-10',status:'In Progress'})],['RULE-001']);
  assert.equal(row(r,'ABC-10','RULE-001').code,'EXCLUDED_PARENT_STATUS');
});

test('C11 RULE-001: normally eligible parent still completes; excluded leaf remains NO_CHILDREN',()=>{
  const r=evaluate([issue('ABC-10',{status:'In Progress'}),issue('ABC-11',{parentKey:'ABC-10',status:'Done'}),issue('ABC-12',{status:'Hold'})],['RULE-001']);
  assert.equal(row(r,'ABC-10','RULE-001').outcome,'PROPOSED');
  assert.equal(row(r,'ABC-10','RULE-001').after,'Done');
  assert.equal(row(r,'ABC-12','RULE-001').code,'NO_CHILDREN');
});

test('C11 RULE-005: Sub-task parent is never synchronized, even if it has a child',()=>{
  const r=evaluate([issue('ABC-10',{type:'Sub-task',dueDate:'2026-12-10'}),issue('ABC-11',{parentKey:'ABC-10',dueDate:'2026-12-12'})],['RULE-005']);
  assert.equal(row(r,'ABC-10','RULE-005').code,'PARENT_TYPE_NOT_SUPPORTED');
  assert.equal(row(r,'ABC-10','RULE-005').outcome,'SKIP');
});

test('C11 RULE-005: Task and Epic both remain valid parent synchronization targets',()=>{
  const issues=[issue('ABC-10',{type:'Task',dueDate:'2026-12-10'}),issue('ABC-11',{parentKey:'ABC-10',dueDate:'2026-12-12'}),
    issue('ABC-20',{type:'에픽',dueDate:'2026-11-10'}),issue('ABC-21',{parentKey:'ABC-20',dueDate:'2026-11-11'})];
  const r=evaluate(issues,['RULE-005']);
  for(const key of ['ABC-10','ABC-20'])assert.equal(row(r,key,'RULE-005').outcome,'PROPOSED');
  assert.equal(row(r,'ABC-10','RULE-005').after,'2026-12-12');
  assert.equal(row(r,'ABC-20','RULE-005').after,'2026-11-11');
});

test('C11 RULE-004: short milestone matches M5 (Pre-Production) and exact M5',()=>{
  const issues=[issue('ABC-10',{type:'Epic',versions:['M5 (Pre-Production)'],components:['Managing']}),issue('ABC-11',{parentKey:'ABC-10',components:['UI']}),
    issue('ABC-20',{type:'에픽',versions:['M5'],components:['Managing']}),issue('ABC-21',{parentKey:'ABC-20',components:['FX']})];
  const r=evaluate(issues,['RULE-004']);
  assert.equal(row(r,'ABC-10','RULE-004').outcome,'PROPOSED');
  assert.equal(row(r,'ABC-20','RULE-004').outcome,'PROPOSED');
  assert.match(row(r,'ABC-10','RULE-004').after,/Managing.*UI/);
});

test('C11 RULE-004: M5 must not match M50 or XM5 or M5Alpha',()=>{
  const values=['M50 (Pre-Production)','XM5','M5Alpha'];
  for(const version of values){
    const r=evaluate([issue('ABC-10',{type:'Epic',versions:[version]}),issue('ABC-11',{parentKey:'ABC-10',components:['FX']})],['RULE-004']);
    assert.equal(row(r,'ABC-10','RULE-004').code,'MILESTONE_MISMATCH',`false match for ${version}`);
  }
});

test('C11 fixed-order six-rule evaluation remains isolated from Jira Production Write',()=>{
  const data=[issue('ABC-10',{type:'Epic',status:'In Progress',components:['Managing']}),
    issue('ABC-11',{parentKey:'ABC-10',status:'Done',components:['UI'],startDate:'2026-11-01',dueDate:'2026-11-10',
      versions:['M5 (Pre-Production)']})];
  const result=evaluate(data,baseProfile.enabledRules);
  assert.equal(row(result,'ABC-10','RULE-001').code,'CANDIDATE');
  assert.equal(row(result,'ABC-10','RULE-004').code,'CANDIDATE');
  assert.equal(row(result,'ABC-11','RULE-004').code,'NOT_EPIC');
  assert.ok([...result.values()].flat().every(x=>x.outcome==='PROPOSED'||x.outcome==='SKIP'));
});
