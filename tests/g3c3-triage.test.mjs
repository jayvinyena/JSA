/** BUILD_MARKER: JSA_LOCAL_G3C4_V1_5_5_20261105 | Pure diagnostic acceptance */
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildParityTriage} from '../dist/parity-triage.mjs';
const profile={projectKey:'DEMO',sourceMode:'JIRA'};
const run={status:'SUCCESS',stage:'COMPLETE',truncated:false,issueCount:100,contextCount:130,auditCount:90,hierarchyVerified:true,issueLimit:1000};
const item=(issueKey,ruleId,field,outcome)=>({issueKey,ruleId,field,outcome,opsValue:'',localValue:'',opsStatus:'',localStatus:'',reason:''});
const report=(rows,confirmedScope=true,sourceRunId='OPS-1')=>({sourceRunId,rows,confirmedScope,warnings:[]});
test('G3-C3: differences are grouped by rule with high-priority skip/conflict review guidance',()=>{
 const t=buildParityTriage(report([item('DEMO-100','RULE-001','status','OPS_ONLY'),item('DEMO-200','RULE-004','components','VALUE_DIFF'),item('DEMO-300','RULE-006','dueDate','SKIP_CONFLICT')]),run,profile);
 assert.equal(t.readiness,'DIFFERENCES_FOUND');
 assert.equal(t.differences.length,3);
 assert.equal(t.differences[0].category,'SCOPE');
 assert.equal(t.differences[1].category,'SAFETY');
 assert.equal(t.rules.find(r=>r.ruleId==='RULE-004').differences,1);
 assert.match(t.differences[2].nextCheck,/후손 컴포넌트/);
 assert.doesNotMatch(t.note,/PASS로 확정/);
});
test('G3-C3: DEMO matching cannot pass real-site parity or serve as Jira evidence',()=>{
 const t=buildParityTriage(report([item('DEMO-102','RULE-004','components','MATCH')]),{...run,issueCount:8,hierarchyVerified:false,auditCount:0},{...profile,sourceMode:'DEMO',projectKey:'DEMO'});
 assert.equal(t.readiness,'DEMO_ONLY');
 assert.equal(t.checks.find(c=>c.code==='SOURCE_TYPE').status,'BLOCK');
 assert.equal(t.differences.length,0);
});
test('G3-C3: truncated input and unconfirmed scope must be marked blocked even with MATCH',()=>{
 const t=buildParityTriage(report([item('DEMO-100','RULE-001','status','MATCH')],false),{...run,truncated:true,hierarchyVerified:false,auditCount:0},profile);
 assert.equal(t.readiness,'EVIDENCE_INCOMPLETE');
 assert.equal(t.checks.find(c=>c.code==='READ_SCOPE').status,'BLOCK');
 assert.equal(t.checks.find(c=>c.code==='MANUAL_SCOPE').status,'BLOCK');
 assert.equal(t.checks.find(c=>c.code==='HIERARCHY').status,'WARN');
});
test('G3-C3: synthetic operational export cannot masquerade as Jira evidence',()=>{
 const t=buildParityTriage(report([item('DEMO-100','RULE-002','startDate','MATCH')],true,'DEMO_GS_DRYRUN_SYNTHETIC'),run,profile);
 assert.equal(t.readiness,'EVIDENCE_INCOMPLETE');
 assert.equal(t.checks.find(c=>c.code==='SYNTHETIC_SOURCE').status,'BLOCK');
});
