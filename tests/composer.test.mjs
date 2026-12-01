/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | dual menu, preset protection, demo and THEN composer */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../dist/store.mjs';import {DEMO_ID,DEMO_ISSUES} from '../dist/demo.mjs';
import {COMPOSER_SCHEMA,validateComposedRule,simulateComposedRule} from '../dist/composed-rules.mjs';
import {RULE_CATALOG} from '../dist/rule-catalog.mjs';
import {DRAFT_PRESETS} from '../dist/rule-drafts.mjs';
const base={profileId:DEMO_ID,name:'완료 후 검수 표시',trigger:'MANUAL',match:'ALL',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'},{type:'SET_FIELD',field:'priority',value:'High'}]};
test('catalog preserves all 6 built-ins and categorized THEN composer offers 12 primitives',()=>{
 assert.deepEqual(RULE_CATALOG.map(x=>x.id),['RULE-001','RULE-006','RULE-002','RULE-003','RULE-005','RULE-004']);
 assert.equal(DRAFT_PRESETS.length,6);assert.equal(COMPOSER_SCHEMA.actions.length,12);assert.equal(COMPOSER_SCHEMA.executable,false);
});
test('demo fixture is isolated and composes real THEN descriptions without Jira requests',()=>{
 assert.equal(DEMO_ISSUES.length,8);
 const input=validateComposedRule(base),preview=simulateComposedRule(input,DEMO_ISSUES);
 assert.equal(preview.sampleCount,8);assert.equal(preview.matchCount,3);
 assert.equal(preview.appliedCount,0);assert.equal(preview.mode,'DEMO_ONLY');
 assert.equal(preview.rows[0].changes.length,2);assert.equal(preview.rows[0].changes[0].after,'review_done');
 assert.equal(preview.rows[0].changes[1].after,'High');
});
test('new rules validate field, action, dates and block unsupported or untyped payload',()=>{
 for(const data of [
  {...base,actions:[{type:'DELETE_ISSUE',value:'YES'}]},
  {...base,actions:[]},
  {...base,actions:[{type:'DATE_OFFSET',field:'dueDate',offsetDays:999}]},
  {...base,actions:[{type:'SET_FIELD',field:'dueDate',value:'2026-02-30'}]},
  {...base,actions:[{type:'SET_FIELD',field:'status',value:'Done'}]},
  {...base,actions:[{type:'COPY_FIELD',field:'dueDate',fromField:'priority'}]},
  {...base,actions:[{type:'ADD_LABEL',value:'x y'}]},
  {...base,actions:Array(6).fill({type:'ADD_LABEL',value:'label'})},
  {...base,conditions:[{field:'dueDate',operator:'empty',value:''},{field:'dueDate',operator:'empty',value:''}]}
 ]) assert.throws(()=>validateComposedRule(data));
 assert.equal(validateComposedRule({...base,actions:[{type:'DATE_OFFSET',field:'startDate',offsetDays:-3}]}).actions.length,1);
});
test('SQLite creates one demo profile; preserves legacy condition drafts and separates composed drafts after restart',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g2-v120-'));
 try{
  let store=new Store(dir);const profile=store.getProfile(DEMO_ID);assert.equal(profile.sourceMode,'DEMO');
  assert.equal(profile.projectKey,'DEMO');assert.ok(profile.enabledRules.includes('RULE-001'));
  assert.throws(()=>store.deleteProfile(DEMO_ID));
  const original=store.createRuleDraft({profileId:DEMO_ID,name:'기본 룰 조건',trigger:'SCHEDULED',match:'ALL',actionRuleId:'RULE-002',conditions:[]});
  const custom=store.createComposedDraft(validateComposedRule(base));assert.equal(custom.status,'DRAFT');
  assert.equal(store.listComposedDrafts(DEMO_ID).length,1);assert.equal(store.listRuleDrafts(DEMO_ID).length,1);
  store.close();store=new Store(dir);
  assert.equal(store.listProfiles().filter(p=>p.sourceMode==='DEMO').length,1);
  assert.equal(store.getComposedDraft(custom.id).name,'완료 후 검수 표시');
  assert.equal(store.getRuleDraft(original.id).actionRuleId,'RULE-002');
  assert.equal(store.deleteComposedDraft(custom.id),true);assert.equal(store.listRuleDrafts(DEMO_ID).length,1);
  store.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
