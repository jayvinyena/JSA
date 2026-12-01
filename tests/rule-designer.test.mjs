/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | Rule designer draft tests */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {defaultProfileInput, validateProfile} from '../dist/domain.mjs';
import {validateRuleDraft,describeRuleDraft,DRAFT_PRESETS,RULE_DESIGNER_SCHEMA} from '../dist/rule-drafts.mjs';
const base={name:'조건부 시작일 보정',profileId:'12345678-1234-1234-1234-123456789012',trigger:'SCHEDULED',match:'ALL',actionRuleId:'RULE-002',conditions:[{field:'startDate',operator:'empty',value:''},{field:'status',operator:'is',value:'완료'}]};
test('rule drafts validate AND/OR, 6 preset templates, and Korean preview',()=>{
 assert.equal(DRAFT_PRESETS.length,6);
 assert.equal(validateRuleDraft(base).conditions.length,2);
 assert.match(describeRuleDraft(validateRuleDraft(base)),/시작일 비어 있음 그리고 상태 같음/);
 assert.equal(RULE_DESIGNER_SCHEMA.executable,false);
 assert.equal(validateRuleDraft({...base,match:'ANY'}).match,'ANY');
});
test('reject unsupported actions, invalid operators, invalid date, missing comparison, duplicate and >8 conditions',()=>{
 for(const input of [
  {...base,actionRuleId:'DELETE_ISSUE'},
  {...base,conditions:[{field:'status',operator:'empty',value:''}]},
  {...base,conditions:[{field:'startDate',operator:'is',value:'tomorrow'}]},
  {...base,conditions:[{field:'status',operator:'is',value:''}]},
  {...base,conditions:[...base.conditions,base.conditions[0]]},
  {...base,conditions:Array(9).fill(base.conditions[0])},
  {...base,trigger:'ON_CHANGE'},
  {...base,profileId:'ANOTHER_PROJECT'}
 ])assert.throws(()=>validateRuleDraft(input));
});
test('SQLite rule draft create, edit, reopen, project isolation, cascade delete',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-rule-draft-'));
 try {
  let store=new Store(dir);
  const profile=store.createProfile(validateProfile({...defaultProfileInput(),name:'Demo',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'DEMO'}));
  const other=store.createProfile(validateProfile({...defaultProfileInput(),name:'Second',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'XYZ'}));
  const created=store.createRuleDraft(validateRuleDraft({...base,profileId:profile.id}));
  assert.equal(created.status,'DRAFT');assert.equal(store.listRuleDrafts(other.id).length,0);
  assert.equal(store.listRuleDrafts(profile.id).length,1);
  assert.throws(()=>store.updateRuleDraft(created.id,validateRuleDraft({...base,profileId:other.id})));
  store.updateRuleDraft(created.id,validateRuleDraft({...base,profileId:profile.id,name:'변경됨',match:'ANY'}));
  store.close();store=new Store(dir);
  assert.equal(store.getRuleDraft(created.id).name,'변경됨');
  assert.equal(store.getRuleDraft(created.id).match,'ANY');
  assert.equal(store.deleteProfile(profile.id),true);
  assert.equal(store.getRuleDraft(created.id),null);
  store.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
