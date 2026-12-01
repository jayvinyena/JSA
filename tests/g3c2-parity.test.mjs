/** BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_1_20261105 | read-only parity comparison tests */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../dist/store.mjs';
import {advanceDryRun} from '../dist/dry-run.mjs';
import {parseOperationalExport,compareOperationalParity} from '../dist/parity.mjs';
const demoText=readFileSync(new URL('../fixtures/DEMO_CANDIDATES_SYNTHETIC.csv',import.meta.url),'utf8');
const input=[{issueKey:'DEMO-101',ruleName:'RULE-001 · 상위 상태 동기화',field:'status',after:'Done',outcome:'PROPOSED',code:'CANDIDATE',reason:'진행'}];
const base={exportText:demoText,localRows:input,localRunId:'local-01',profileKey:'DEMO',statusGroups:{done:['Done'],progress:['In Progress']},confirmedScope:false};
const csv=(rows)=>['run_id,issue_key,rule_id,action_type,target_value,status',...rows].join('\n');
test('G3-C2: parse Apps Script Work export with quoted cells, CSV & DEMO fixture',()=>{
 const data=parseOperationalExport(demoText);assert.equal(data.runId,'DEMO_GS_DRYRUN_20261105');assert.equal(data.rows.length,6);
 assert.equal(data.rows[0].issue_key,'DEMO-101');
});
test('G3-C2: Google Sheets TSV, SYSTEM rows excluded',()=>{
 const data=parseOperationalExport(['run_id\tissue_key\trule_id\taction_type\ttarget_value\tstatus',
  'r1\tDEMO-101\tRULE-001\tSTATUS_TRANSITION\tDone\tDRY_RUN','r1\tDEMO-101\tSYSTEM\tHISTORY\t\tSKIP'].join('\n'));
 assert.equal(data.rows.length,1);assert.equal(data.excludedRows,1);
});
test('G3-C2: reject mixed run IDs, non-Dry-Run, malformed source, row limit',()=>{
 assert.throws(()=>parseOperationalExport(csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,DRY_RUN','r2,DEMO-102,RULE-001,STATUS_TRANSITION,Done,DRY_RUN'])),/하나의 run_id/);
 assert.throws(()=>parseOperationalExport(csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,SUCCESS'])),/DRY_RUN\/SKIP/);
 assert.throws(()=>parseOperationalExport('run_id,issue_key\nr1,DEMO-101'),/필수 열/);
 assert.throws(()=>parseOperationalExport('[]'),/1~10000건/);
});
test('G3-C2: status exact match is provisional; no unwarranted PASS',()=>{
 const report=compareOperationalParity({...base,exportText:csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,DRY_RUN'])});
 assert.equal(report.stats.MATCH,1);assert.equal(report.gate,'SCOPE_UNVERIFIED');
 const reviewed=compareOperationalParity({...base,exportText:csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,DRY_RUN']),confirmedScope:true});
 assert.equal(reviewed.gate,'REVIEW_REQUIRED');
});
test('G3-C2: distinct Jira statuses do not become false equivalence',()=>{
 const report=compareOperationalParity({...base,exportText:csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,완료,DRY_RUN'])});
 assert.equal(report.stats.VALUE_DIFF,1);assert.equal(report.gate,'DIFFERENCES_FOUND');
});
test('G3-C2: operation-only and local-only candidates are classified',()=>{
 const report=compareOperationalParity(base);
 assert.equal(report.stats.MATCH,1);assert.equal(report.stats.OPS_ONLY,6);
 assert.equal(report.rows.length,7);
 const another=compareOperationalParity({...base,exportText:csv(['r1,DEMO-999,RULE-001,STATUS_TRANSITION,Done,DRY_RUN'])});
 assert.equal(another.stats.LOCAL_ONLY,1);assert.equal(another.stats.OPS_ONLY,1);
});
test('G3-C2: explicit operating SKIP is a conflict with independent proposal',()=>{
 const report=compareOperationalParity({...base,exportText:csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,SKIP'])});
 assert.equal(report.stats.SKIP_CONFLICT,1);
});
test('G3-C2: duplicate candidates do not silently overwrite results',()=>{
 const report=compareOperationalParity({...base,exportText:csv(['r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,DRY_RUN','r1,DEMO-101,RULE-001,STATUS_TRANSITION,Done,DRY_RUN'])});
 assert.equal(report.stats.DUPLICATE_CONFLICT,1);
});
test('G3-C2: components are compared as additive unordered sets',()=>{
 const report=compareOperationalParity({...base,localRows:[{issueKey:'DEMO-101',ruleName:'RULE-004 · 컴포넌트',field:'components',after:'System, UI',outcome:'PROPOSED',code:'CANDIDATE',reason:'x'}],
 exportText:csv(['r1,DEMO-101,RULE-004,SYNC_EPIC_COMPONENTS,"UI, System",DRY_RUN'])});
 assert.equal(report.stats.MATCH,1);
});
test('G3-C2: completed-date-range expands to startDate and dueDate field comparisons',()=>{
 const local=[{issueKey:'DEMO-102',ruleName:'RULE-006 · 완료 일정',field:'startDate,dueDate',after:'2026-11-03 / 2026-11-03',outcome:'PROPOSED',code:'CANDIDATE',reason:''}];
 const report=compareOperationalParity({...base,localRows:local,exportText:csv(['r1,DEMO-102,RULE-006,SET_COMPLETED_DATE_RANGE,2026-11-03 / 2026-11-03,DRY_RUN'])});
 assert.equal(report.stats.MATCH,2);assert.equal(report.rows.length,2);
});
test('G3-C2: full DEMO comparison and SQLite persistence after reopen',async t=>{
 const dataDir=mkdtempSync(join(tmpdir(),'jsa-g3c2-'));t.after(()=>rmSync(dataDir,{force:true,recursive:true}));
 let db=new Store(dataDir);const profile=db.listProfiles().find(p=>p.sourceMode==='DEMO');
 const run=db.createDryRun(profile,1000,undefined,{rules:profile.enabledRules,filters:{},scopeNote:'DEMO'});
 let finished;for(let i=0;i<30;i++){finished=await advanceDryRun(db,{fetchIssuePage:async()=>({issues:[],nextPageToken:null,isLast:true})},run.id);if(finished.status==='SUCCESS')break;}
 assert.equal(finished.status,'SUCCESS');const localRows=db.getParityEvaluationRows(run.id);
 const report=compareOperationalParity({...base,localRows,localRunId:run.id,confirmedScope:true});
 assert.equal(report.stats.MATCH,7);assert.equal(report.gate,'REVIEW_REQUIRED');
 const reportId=db.createParityReport(report);db.close();db=new Store(dataDir);t.after(()=>db.close());
 assert.equal(db.getParityReport(reportId).stats.MATCH,7);assert.equal(db.listParityReports(run.id)[0].id,reportId);
});
