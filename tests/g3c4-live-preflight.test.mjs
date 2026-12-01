/** BUILD_MARKER: JSA_LOCAL_G3C4_V1_5_5_20261105 | Live preflight read-only / negative guards */
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLivePreflight} from '../dist/live-preflight.mjs';
import {JiraClient} from '../dist/jira.mjs';
const profile={sourceMode:'JIRA',id:'p-1',projectKey:'DEMO',name:'DEMO',jiraBaseUrl:'https://example.atlassian.net',
 extraJql:'',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',
 targetMilestone:'M4',doneStatuses:['완료'],progressStatuses:['진행 중'],excludedStatuses:['Hold'],
 allowedEditorEmails:['sample.user@example.org'],allowedEditorDisplayNames:['Automation for Jira'],enabledRules:['RULE-001','RULE-004'],createdAt:'',updatedAt:''};
const run={id:'x-1',runKind:'BASE_RULE_EVAL',status:'SUCCESS',stage:'COMPLETE',projectKey:'DEMO',issueLimit:1000,issueCount:500,
 contextCount:650,auditCount:150,hierarchyVerified:true,enabledRules:['RULE-001','RULE-004'],truncated:false,createdAt:'2026-11-05T08:00:00.000Z'};
const probe={site:profile.jiraBaseUrl,projectKey:'DEMO',displayName:'tester',sampleKeys:['DEMO-2','DEMO-10'],sampleStatuses:['완료'],hasMore:true,
 fieldIds:['customfield_10015','duedate','fixVersions']};
test('G3-C4 positive read-only preflight never declares parity PASS',()=>{
 const result=buildLivePreflight(profile,run,probe);
 assert.equal(result.readiness,'REVIEW_REQUIRED');
 assert.ok(result.checks.every(c=>c.status!=='BLOCK'));
 assert.equal(result.checks.find(c=>c.code==='SOURCE_SNAPSHOT').status,'WARN');
 assert.match(result.configurationFingerprint,/^[0-9a-f]{20}$/);
 assert.match(result.note,/동등성 PASS를 선언할 수 없습니다/);
});
test('G3-C4 project, field and truncated run mismatches block',()=>{
 const r=buildLivePreflight(profile,{...run,truncated:true},{...probe,projectKey:'ABC',fieldIds:['duedate','fixVersions']});
 assert.equal(r.readiness,'BLOCKED');
 for(const key of ['PROJECT','FIELDS','SCOPE'])assert.equal(r.checks.find(x=>x.code===key).status,'BLOCK');
});
test('G3-C4 missing protected editors and missing audit warn, not pass',()=>{
 const r=buildLivePreflight({...profile,allowedEditorEmails:[],allowedEditorDisplayNames:[]},
 {...run,enabledRules:['RULE-002','RULE-003'],auditCount:0,hierarchyVerified:false},probe);
 assert.equal(r.checks.find(x=>x.code==='DATE_EDITORS').status,'WARN');
 assert.equal(r.checks.find(x=>x.code==='AUDIT').status,'WARN');
 assert.equal(r.checks.find(x=>x.code==='HIERARCHY').status,'WARN');
});
test('G3-C4 probe reads only myself, project, fields and limited JQL; no Jira mutations',async()=>{
 const requests=[];
 const fake=async(url,opts)=>{
  requests.push({url,method:opts.method||'GET',body:opts.body});
  const path=new URL(url).pathname;
  let body;
  if(path.endsWith('/myself'))body={displayName:'Tester',accountId:'user-1'};
  else if(path.endsWith('/project/DEMO'))body={name:'DEMO',key:'DEMO'};
  else if(path.endsWith('/field'))body=[{id:'customfield_10015'},{id:'duedate'},{id:'fixVersions'}];
  else if(path.endsWith('/search/jql'))body={issues:[{id:'100',key:'DEMO-2',fields:{summary:'Test',issuetype:{name:'에픽'},status:{name:'완료'},fixVersions:[],components:[]}}],isLast:true};
  else throw new Error('Unexpected call '+path);
  return {ok:true,status:200,json:async()=>body,headers:{get:()=>null}};
 };
 const c=new JiraClient('example@example.org','in-memory-fake-token',fake);
 const p=await c.probeLiveProject(profile);
 assert.deepEqual(p.sampleKeys,['DEMO-2']);
 assert.deepEqual(p.fieldIds,['customfield_10015','duedate','fixVersions']);
 assert.deepEqual(requests.map(r=>r.method),['GET','GET','GET','POST']);
 assert.equal(JSON.parse(requests[3].body).maxResults,5);
 assert.match(JSON.parse(requests[3].body).jql,/project = "DEMO"/);
 assert.ok(requests.every(r=>!/\/issue\/[^/]+/.test(new URL(r.url).pathname)));
});
