/** BUILD_MARKER: JSA_LOCAL_G3C6_V1_5_7_20261106 | Frozen scope, approximate count, cap triage and UI */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {buildRunScopeEvidence} from '../dist/scope-evidence.mjs';
import {buildLivePreflight} from '../dist/live-preflight.mjs';
import {defaultProfileInput,validateProfile} from '../dist/domain.mjs';
import {JiraClient} from '../dist/jira.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
const frozen=validateProfile({...defaultProfileInput(),name:'DEMO 운영',jiraBaseUrl:'https://example.atlassian.net',projectKey:'DEMO',
 targetMilestone:'M4 (Pre-Production)',scopeToMilestone:true,enabledRules:['RULE-001','RULE-002','RULE-003','RULE-004','RULE-006']});
const run={id:'run-1',profileId:'profile-1',projectKey:'DEMO',runKind:'BASE_RULE_EVAL',status:'SUCCESS',stage:'COMPLETE',issueLimit:1000,issueCount:1000,
 truncated:true,createdAt:'2026-11-06T01:25:51Z',enabledRules:[...frozen.enabledRules],contextCount:5469,auditCount:5469,hierarchyVerified:true};
const probe={site:frozen.jiraBaseUrl,projectKey:'DEMO',displayName:'test',fieldIds:['customfield_10015','duedate','fixVersions'],sampleKeys:['DEMO-123'],sampleStatuses:['완료'],hasMore:true};
test('G3-C6 capped real run is explicitly BLOCKED with exact JQL and limit in scope evidence',()=>{
 const evidence=buildRunScopeEvidence(frozen,run,frozen);
 assert.match(evidence.effectiveJql,/fixVersion = "M4 \(Pre-Production\)"/);
 assert.equal(evidence.milestoneScoped,true);assert.equal(evidence.issueCount,1000);assert.equal(evidence.issueLimit,1000);
 assert.equal(evidence.truncated,true);assert.equal(evidence.hasMoreAtLimit,true);
 assert.deepEqual(evidence.disabledRules,['RULE-005']);
 assert.match(evidence.nextAction,/새 Dry Run/);
 const p=buildLivePreflight(frozen,run,probe,frozen);
 assert.equal(p.readiness,'BLOCKED');assert.equal(p.scope.effectiveJql,evidence.effectiveJql);
 assert.equal(p.checks.find(x=>x.code==='SCOPE').status,'BLOCK');
 assert.equal(p.checks.find(x=>x.code==='NEXT_ACTION').status,'BLOCK');
 assert.equal(p.checks.find(x=>x.code==='RULE_COVERAGE').status,'WARN');
});
test('G3-C6 profile edits never retroactively rewrite the saved Run JQL',()=>{
 const active={...frozen,scopeToMilestone:false,targetMilestone:'OTHER',extraJql:'statusCategory != Done',enabledRules:['RULE-001']};
 const evidence=buildRunScopeEvidence(frozen,{...run,issueCount:42,truncated:false},active);
 assert.equal(evidence.milestoneScoped,true);
 assert.equal(evidence.profileChangedAfterRun,true);
 assert.ok(evidence.changedFields.includes('scopeToMilestone'));
 assert.ok(evidence.changedFields.includes('targetMilestone'));
 assert.ok(evidence.changedFields.includes('enabledRules'));
 assert.doesNotMatch(evidence.effectiveJql,/statusCategory/);
 const report=buildLivePreflight(frozen,{...run,truncated:false,issueCount:42},probe,active);
 assert.equal(report.checks.find(x=>x.code==='RUN_PROFILE_CHANGE').status,'WARN');
 assert.match(report.checks.find(x=>x.code==='RUN_PROFILE_CHANGE').detail,/새 Dry Run/);
});
test('G3-C6 milestone value alone does NOT narrow JQL, unscoped run warns and missing RULE-005 remains visible',()=>{
 const profile={...frozen,scopeToMilestone:false};
 const evidence=buildRunScopeEvidence(profile,{...run,issueCount:89,truncated:false},profile);
 assert.equal(evidence.effectiveJql,'project = "DEMO" ORDER BY key ASC');
 assert.equal(evidence.milestoneScoped,false);
 assert.match(evidence.nextAction,/OFF/);
 const report=buildLivePreflight(profile,{...run,issueCount:89,truncated:false},probe,profile);
 assert.equal(report.readiness,'REVIEW_REQUIRED');
 assert.equal(report.checks.find(x=>x.code==='MILESTONE_SCOPE').status,'WARN');
 assert.match(report.checks.find(x=>x.code==='RULE_COVERAGE').detail,/RULE-005/);
});
test('G3-C6 approximate count uses ONLY bounded JQL POST, no actual Jira mutations',async()=>{
 const requests=[];
 const fetcher=async(url,options)=>{
  requests.push({url,method:options.method,body:options.body});
  return {ok:true,status:200,json:async()=>({count:1248}),headers:{get:()=>null}};
 };
 const c=new JiraClient('test@example.com','fake-test-token',fetcher);
 const result=await c.estimateIssueCount(frozen);
 assert.deepEqual(result,{count:1248,jql:'project = "DEMO" AND (fixVersion = "M4 (Pre-Production)") ORDER BY key ASC',approximate:true});
 assert.equal(requests.length,1);
 assert.equal(requests[0].method,'POST');
 assert.equal(new URL(requests[0].url).pathname,'/rest/api/3/search/approximate-count');
 assert.deepEqual(JSON.parse(requests[0].body),{jql:result.jql});
});
test('G3-C6 count response must be well-formed and never claims exact result',async()=>{
 const fake=async()=>({ok:true,status:200,json:async()=>({count:'1000'}),headers:{get:()=>null}});
 await assert.rejects(new JiraClient('test@example.com','fake',fake).estimateIssueCount(frozen),/응답이 올바르지/);
});
test('G3-C6 UI exposes immediate estimate, frozen run scope, and CSV scope metadata',()=>{
 const ui=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 for(const id of ['dry-scope-estimate','dry-scope-estimate-feedback','dry-run-scope','live-scope-summary'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(ui,/\/api\/scope\/estimate/);assert.match(ui,/effectiveJql.*milestoneScoped.*milestoneField.*targetMilestone.*issueLimit.*issueCount.*truncated/);
 assert.match(ui,/실행 당시 범위/);
});
test('G3-C6 local HTTP scope evidence is bound to a persisted demo Run; estimate fails closed offline',async()=>{
 const dataDir=mkdtempSync(join(tmpdir(),'jsa-g3c6-'));
 const port=36500+Math.floor(Math.random()*1000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dataDir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const post=(path,body)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json','X-JSA-Client':'local-ui',Origin:url},body:JSON.stringify(body)});
 try{
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(url+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,40));}
  assert.ok(ready);
  const created=await post('/api/runs',{profileId:DEMO_ID,baseRules:true,issueLimit:100});assert.equal(created.status,201);
  const run=(await created.json()).run;
  const result=await fetch(url+'/api/runs/'+run.id);assert.equal(result.status,200);
  const detail=await result.json();assert.equal(detail.scope.runId,run.id);
  assert.equal(detail.scope.milestoneScoped,false);assert.equal(detail.scope.sourceMode,'DEMO');
  assert.match(detail.scope.effectiveJql,/project = "DEMO"/);
  const forbidden=await post('/api/scope/estimate',{profileId:DEMO_ID,issueLimit:100});assert.equal(forbidden.status,422);
  const badHeader=await fetch(url+'/api/scope/estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profileId:DEMO_ID,issueLimit:100})});
  assert.equal(badHeader.status,403);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,100));rmSync(dataDir,{recursive:true,force:true});}
});
