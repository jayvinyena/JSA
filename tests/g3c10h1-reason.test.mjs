/** BUILD_MARKER: JSA_LOCAL_G3C10H1_V1_5_13_20261109 | precise read-only reasons */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../dist/store.mjs';
import { DEMO_ID, DEMO_ISSUES } from '../dist/demo.mjs';
import { evaluateBaseline } from '../dist/baseline-evaluation.mjs';

function fixture(t) {
 const dir=mkdtempSync(join(tmpdir(),'jsa-c10h1-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=new Store(dir);t.after(()=>db.close());
 return db.getProfile(DEMO_ID);
}
function evaluate(profile,issues=DEMO_ISSUES,options={}){
 return evaluateBaseline(profile,issues,{rules:[...profile.enabledRules],filters:{},scopeNote:'readonly'},
  {truncated:false,hierarchyVerified:true,...options});
}
const row=(result,key,rule)=>result.get(key).find(x=>x.ruleName.startsWith(rule));

test('G3-C10H1: capped snapshot names the scope limitation without assuming a missing parent',t=>{
 const p=fixture(t),result=evaluate(p,DEMO_ISSUES.slice(0,3),{truncated:true,hierarchyVerified:false});
 const item=row(result,'DEMO-101','RULE-001');
 assert.equal(item.code,'INCOMPLETE_HIERARCHY');
 assert.match(item.reason,/조회 상한 도달.*3건/);
 assert.doesNotMatch(item.reason,/부모 참조 누락/);
 assert.equal(item.outcome,'SKIP');
});

test('G3-C10H1: extra JQL is identified as an incomplete hierarchy source',t=>{
 const p={...fixture(t),extraJql:'status = Done'};
 const item=row(evaluate(p,DEMO_ISSUES,{hierarchyVerified:false}),'DEMO-101','RULE-001');
 assert.match(item.reason,/추가 JQL/);
 assert.doesNotMatch(item.reason,/조회 상한 도달/);
});

test('G3-C10H2: missing parent blocks only the broken branch, not an unrelated issue',t=>{
 const p=fixture(t);
 const issues=DEMO_ISSUES.map(i=>i.key==='DEMO-108'?{...i,parentKey:'DEMO-999'}:i);
 const result=evaluate(p,issues);
 const own=row(result,'DEMO-108','RULE-004');
 const other=row(result,'DEMO-101','RULE-001');
 assert.equal(own.code,'NOT_EPIC'); // a leaf non-Epic is not a hierarchy-dependent RULE-004 target
 assert.match(own.reason,/Epic 유형이 아님/);
 assert.notEqual(other.code,'INCOMPLETE_HIERARCHY');
 assert.doesNotMatch(other.reason,/부모 참조 누락|계층 판정/);
});

test('G3-C10H1: multi-cause reason keeps independent cap and missing-reference evidence',t=>{
 const p={...fixture(t),extraJql:'status = Done'};
 const issues=DEMO_ISSUES.map(i=>i.key==='DEMO-108'?{...i,parentKey:'DEMO-999'}:i);
 const r=row(evaluate(p,issues,{truncated:true,hierarchyVerified:false}),'DEMO-101','RULE-004');
 assert.match(r.reason,/조회 상한 도달/);
 assert.match(r.reason,/추가 JQL/);
 assert.doesNotMatch(r.reason,/관련 계층의|해당 일감의 상위/);
 assert.equal(r.outcome,'SKIP');
});

test('G3-C10H1: existing due date and earlier RULE-006 candidate have different explanations',t=>{
 const p=fixture(t),result=evaluate(p);
 const existing=row(result,'DEMO-103','RULE-003');
 const generated=row(result,'DEMO-102','RULE-003');
 assert.equal(existing.code,'NO_CHANGE');
 assert.match(existing.reason,/기존 종료일 2026-11-01/);
 assert.doesNotMatch(existing.reason,/앞선 RULE-006/);
 assert.equal(generated.code,'NO_CHANGE');
 assert.match(generated.reason,/앞선 RULE-006이 종료일 2026-11-03/);
});

test('G3-C10H1: rule-006 skip separates non-done status and existing due date',t=>{
 const p=fixture(t),result=evaluate(p);
 const noDone=row(result,'DEMO-105','RULE-006');
 const both=row(result,'DEMO-106','RULE-006');
 assert.equal(noDone.code,'NOT_APPLICABLE');
 assert.match(noDone.reason,/현재 상태 '할 일'는 완료 상태가 아님/);
 assert.doesNotMatch(noDone.reason,/종료일.*설정됨/);
 assert.match(both.reason,/현재 상태 '진행 중'는 완료 상태가 아님/);
 assert.match(both.reason,/현재 종료일 2026-11-30이 이미 설정됨/);
});

test('G3-C10H1: existing start and earlier RULE-006 start have different explanations',t=>{
 const p=fixture(t),result=evaluate(p);
 const existing=row(result,'DEMO-101','RULE-002');
 const generated=row(result,'DEMO-102','RULE-002');
 assert.match(existing.reason,/기존 시작일 2026-10-01/);
 assert.match(generated.reason,/앞선 RULE-006이 시작일 2026-11-03/);
});
