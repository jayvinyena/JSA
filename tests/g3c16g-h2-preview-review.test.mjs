/** BUILD_MARKER: JSA_LOCAL_G3C16G_H2_V1_5_36_20261110 | preview counts and read-only issue checks */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateComposedRule,simulateReadOnlyJiraRule,validateComposedRule} from '../dist/composed-rules.mjs';
const rule=actions=>validateComposedRule({profileId:'aaaaaaa1-2222-4333-8444-555555555555',name:'테스트',trigger:'MANUAL',match:'ALL',
  conditions:[{field:'status',operator:'is',value:'완료'}],actions});
const issue=(i,patch={})=>({key:`DEMO-${i}`,summary:`테스트 ${i}`,status:'완료',issueType:'Task',priority:'High',assignee:'',startDate:'',dueDate:'2026-11-10',
  labels:['review_done'],components:['Art'],versions:[],parentKey:'',...patch});
const snapshot=partial=>({scopeJql:'project = DEMO',partial,limit:250,received:4,pageCount:partial?5:1});

test('matched != changed: no-op label and no-op date produce zero expected mutations',()=>{
 const r=simulateReadOnlyJiraRule(rule([{type:'ADD_LABEL',value:'review_done'},{type:'SHIFT_DATE',field:'dueDate',offsetDays:0}]),[issue(1)],snapshot(false),'2026-11-10');
 assert.equal(r.matchCount,1);assert.equal(r.changeIssueCount,0);assert.equal(r.unchangedIssueCount,1);assert.equal(r.changedActionCount,0);
 assert.equal(r.verificationRequiredCount,0);assert.equal(r.verificationPerformedCount,0);
 assert.equal(r.rows[0].hasChanges,false);assert.ok(r.rows[0].changes.every(c=>!c.changed));
 assert.equal(r.appliedCount,0);assert.equal(r.productionWritesEnabled,false);assert.equal(r.executable,false);
});
test('changed label + unchanged date: one changed operation, no permission claims',()=>{
 const r=simulateReadOnlyJiraRule(rule([{type:'ADD_LABEL',value:'needs_review'},{type:'SHIFT_DATE',field:'dueDate',offsetDays:0}]),[issue(1)],snapshot(false),'2026-11-10');
 assert.equal(r.changeIssueCount,1);assert.equal(r.unchangedIssueCount,0);assert.equal(r.changedActionCount,1);
 assert.deepEqual(r.rows[0].changes.map(c=>c.changed),[true,false]);
 assert.deepEqual(r.rows[0].verificationChecks,['편집 필드·권한·현재값']);
 assert.equal(r.verificationPerformedCount,0);
});
test('workflow change needs transition checks, component change needs component verification',()=>{
 const r=simulateComposedRule(rule([{type:'TRANSITION_STATUS',value:'진행 중'},{type:'ADD_COMPONENT',value:'UI'}]),[issue(1)],'2026-11-10');
 assert.equal(r.changeIssueCount,1);assert.equal(r.changedActionCount,2);
 assert.deepEqual(r.rows[0].verificationChecks,['Workflow 전환·필수 입력','컴포넌트 유효성·편집 권한']);
});
test('same-name workflow transition is not falsely classified as no-op',()=>{
 const r=simulateComposedRule(rule([{type:'TRANSITION_STATUS',value:'완료'}]),[issue(1)],'2026-11-10');
 assert.equal(r.changeIssueCount,1);assert.equal(r.verificationRequiredCount,1);
 assert.equal(r.rows[0].changes[0].changed,true);
 assert.deepEqual(r.rows[0].verificationChecks,['Workflow 전환·필수 입력']);
});
test('counts include all matched issue rows, display remains bounded to 50',()=>{
 const inputs=Array.from({length:120},(_,i)=>issue(i+1,{labels:i%3===0?['keep']:['review_done']}));
 const r=simulateReadOnlyJiraRule(rule([{type:'ADD_LABEL',value:'review_done'}]),inputs,
  {...snapshot(true),received:120},'2026-11-10');
 assert.equal(r.sampleCount,120);assert.equal(r.matchCount,120);assert.equal(r.changeIssueCount,40);
 assert.equal(r.unchangedIssueCount,80);assert.equal(r.verificationRequiredCount,40);
 assert.equal(r.rows.length,50);assert.equal(r.hiddenMatchCount,70);
 assert.equal(r.matchCountExact,false);assert.equal(r.scopeComplete,false);
});
test('condition mismatch is not counted as changed or unchanged',()=>{
 const r=simulateComposedRule(rule([{type:'ADD_LABEL',value:'needs_review'}]),[issue(1,{status:'진행 중'})],'2026-11-10');
 assert.equal(r.sampleCount,1);assert.equal(r.matchCount,0);assert.equal(r.changeIssueCount,0);assert.equal(r.unchangedIssueCount,0);
});
test('browser has accessible counters, explicit partial warning and per-issue GET entry only',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(html,/id="composer-preview-metrics"/);assert.match(html,/id="composer-preview-coverage"/);
 assert.match(html,/확인 상태/);
 assert.match(js,/조건 일치/);assert.match(js,/현재값 변경 없음/);assert.match(js,/scopeComplete===true/);
 assert.match(js,/일감별 확인/);assert.match(js,/loadComposerIssueCapabilities\(\)/);
 assert.match(js,/검증 완료된 일감은 0건/);
 const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
 assert.match(css,/composer-preview-metrics/);assert.match(css,/max-width:900px/);
});
