/** BUILD_MARKER: JSA_LOCAL_G3C16E_V1_5_28_20261110 | categorized actions; local/demo only */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {COMPOSER_SCHEMA, validateComposedRule, simulateComposedRule} from '../dist/composed-rules.mjs';
import {Store} from '../dist/store.mjs';
import {DEMO_ID, DEMO_ISSUES} from '../dist/demo.mjs';
const base={profileId:DEMO_ID,name:'작업 카탈로그 테스트',trigger:'MANUAL',match:'ALL',conditions:[]};
const rule=(...actions)=>validateComposedRule({...base,actions});
const issue=(changes)=>({...DEMO_ISSUES[0],key:'DEMO-200',summary:'예제',startDate:'2026-11-01',dueDate:'',components:['Art, UI','Server'],labels:['old','keep'],status:'진행 중',...changes});
test('12 actions in five categorized groups are draft-only',()=>{
 assert.equal(COMPOSER_SCHEMA.actions.length,12);assert.equal(COMPOSER_SCHEMA.categories.length,5);
 assert.equal(COMPOSER_SCHEMA.executable,false);assert.equal(COMPOSER_SCHEMA.simulationMode,'DEMO_ONLY');
 assert.deepEqual(COMPOSER_SCHEMA.actions.map(a=>a.category).filter((x,i,arr)=>arr.indexOf(x)===i),['FIELD','SCHEDULE','LABEL','COMPONENT','STATUS']);
});
test('legacy 5 action types preserve existing draft schema and simulation',()=>{
 const actions=[{type:'ADD_LABEL',value:'review_done'},{type:'SET_FIELD',field:'priority',value:'High'},
  {type:'DATE_OFFSET',field:'dueDate',offsetDays:2},{type:'COPY_FIELD',field:'startDate',fromField:'dueDate'},
  {type:'TRANSITION_STATUS',value:'완료'}];
 const result=simulateComposedRule(rule(...actions),[issue({})],'2026-11-10');
 assert.equal(result.appliedCount,0);assert.equal(result.mode,'DEMO_ONLY');assert.equal(result.rows[0].changes.length,5);
 assert.equal(result.rows[0].changes[2].after,'2026-11-12');assert.equal(result.rows[0].changes[3].after,'2026-11-12');
});
test('remove, add and replace labels are case insensitive and sequential',()=>{
 const r=rule({type:'REMOVE_LABEL',value:'OLD'},{type:'ADD_LABEL',value:'new'});
 const out=simulateComposedRule(r,[issue({})],'2026-11-10').rows[0].changes;
 assert.equal(out[0].after,'keep');assert.equal(out[1].before,'keep');assert.equal(out[1].after,'keep, new');
 assert.equal(simulateComposedRule(rule({type:'REPLACE_LABELS',value:'only'}),[issue({})]).rows[0].changes[0].after,'only');
 assert.equal(simulateComposedRule(rule({type:'ADD_LABEL',value:'OLD'}),[issue({})]).rows[0].changes[0].after,'old, keep');
});
test('components preserve comma-containing names and implement exact removal and replacement',()=>{
 const r=rule({type:'REMOVE_COMPONENT',value:'Art, UI'},{type:'ADD_COMPONENT',value:'Animation'});
 const result=simulateComposedRule(r,[issue({})]).rows[0].changes;
 assert.equal(result[0].after,'Server');assert.equal(result[1].after,'Server, Animation');
 assert.equal(simulateComposedRule(rule({type:'REPLACE_COMPONENTS',value:'New Component'}),[issue({})]).rows[0].changes[0].after,'New Component');
 assert.equal(simulateComposedRule(rule({type:'ADD_COMPONENT',value:'server'}),[issue({})]).rows[0].changes[0].after,'Art, UI, Server');
});
test('clear only optional fields; date shift is based on existing date and ignores empty',()=>{
 const changes=simulateComposedRule(rule({type:'SHIFT_DATE',field:'startDate',offsetDays:7},{type:'CLEAR_FIELD',field:'assignee'}),[issue({assignee:'A'})]).rows[0].changes;
 assert.equal(changes[0].after,'2026-11-08');assert.equal(changes[1].after,'—');
 assert.equal(simulateComposedRule(rule({type:'SHIFT_DATE',field:'dueDate',offsetDays:7}),[issue({})]).rows[0].changes[0].after,'—');
 assert.throws(()=>rule({type:'CLEAR_FIELD',field:'priority'}));
 assert.throws(()=>rule({type:'SHIFT_DATE',field:'priority',offsetDays:1}));
 assert.throws(()=>rule({type:'SHIFT_DATE',field:'dueDate',offsetDays:1.5}));
 assert.throws(()=>rule({type:'SHIFT_DATE',field:'dueDate',offsetDays:366}));
 assert.throws(()=>rule({type:'SET_FIELD',field:'startDate',value:'2026-02-30'}));
});
test('conflicts blocked for same field, full replacement vs other changes, but separate additions allowed',()=>{
 assert.throws(()=>rule({type:'REPLACE_LABELS',value:'a'},{type:'ADD_LABEL',value:'b'}));
 assert.throws(()=>rule({type:'ADD_COMPONENT',value:'A'},{type:'REPLACE_COMPONENTS',value:'B'}));
 assert.throws(()=>rule({type:'ADD_LABEL',value:'a'},{type:'REMOVE_LABEL',value:'A'}));
 assert.throws(()=>rule({type:'SHIFT_DATE',field:'dueDate',offsetDays:1},{type:'DATE_OFFSET',field:'dueDate',offsetDays:2}));
 assert.equal(rule({type:'ADD_LABEL',value:'a'},{type:'ADD_LABEL',value:'b'}).actions.length,2);
 assert.throws(()=>rule({type:'ADD_COMPONENT',value:'A\nB'}));
 assert.throws(()=>rule({type:'CLEAR_FIELD',field:'summary'}));
 assert.throws(()=>rule({type:'SEND_WEBHOOK',value:'https://example.com'}));
});
test('SQLite persists expanded actions after restart without schema migration or changing fixed-rule drafts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c16e-'));
 try{
  let db=new Store(dir);
  const fixed=db.createRuleDraft({profileId:DEMO_ID,name:'기존 룰',trigger:'MANUAL',match:'ALL',conditions:[],actionRuleId:'RULE-001'});
  const saved=db.createComposedDraft(rule({type:'REMOVE_LABEL',value:'old'},{type:'ADD_COMPONENT',value:'UI'}));
  db.close();db=new Store(dir);
  assert.deepEqual(db.getComposedDraft(saved.id).actions.map(x=>x.type),['REMOVE_LABEL','ADD_COMPONENT']);
  assert.equal(db.getRuleDraft(fixed.id).actionRuleId,'RULE-001');db.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('UI category, operation, field selection and production write block remain',()=>{
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const src=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 assert.match(js,/function composerActionMeta/);assert.match(js,/state\.composerSchema\.categories/);
 assert.match(js,/document\.createElement\('optgroup'\)/);
 assert.match(js,/filter\(x=>x\.category===c\.id\)/);
 assert.match(html,/data-automation-mode="composer"/);
 assert.match(src,/pathname==='\/api\/production\/execute'/);
 assert.match(src,/writeJson\(res,403/);
});
