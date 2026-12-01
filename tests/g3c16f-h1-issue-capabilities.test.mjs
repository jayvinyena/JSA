/** BUILD_MARKER: JSA_LOCAL_G3C16F_H1_V1_5_32_20261110 | GET-only issue advisory focus */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {DEMO_ID} from '../dist/demo.mjs';
import {JiraClient} from '../dist/jira.mjs';
import {resolveIssueCapabilities,validateIssueKey} from '../dist/action-capabilities.mjs';
const demo={id:DEMO_ID,sourceMode:'DEMO',projectKey:'DEMO',jiraBaseUrl:'local://demo',startDateField:'customfield_10015',dueDateField:'duedate'};
const jira={...demo,id:'aaaaaaa1-2222-4333-8444-555555555555',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net'};

test('Jira issue key validation prevents cross-project and malformed lookup before any network',()=>{
 assert.equal(validateIssueKey(jira,' demo-321 '),'DEMO-321');
 for(const key of ['OTHER-321','DEMO-0','DEMO-1/../', 'DEMO-11?x=1','','DEMO-001;'])
  assert.throws(()=>validateIssueKey(jira,key),/선택된 프로젝트/);
});
test('issue editmeta only marks individual field candidates; missing fields remain unavailable',()=>{
 const meta={editableFieldIds:['summary','labels','duedate','components'],transitions:[{id:'1',targetStatus:'Done',requiredFields:[],fieldsComplete:true},{id:'2',targetStatus:'Review',requiredFields:['resolution'],fieldsComplete:true}]};
 const cap=resolveIssueCapabilities(jira,'DEMO-17',meta);
 assert.equal(cap.productionWritesEnabled,false);assert.equal(cap.canExecute,false);
 assert.equal(cap.actions.find(x=>x.type==='SET_FIELD').fieldStates.startDate,'UNAVAILABLE');
 assert.equal(cap.actions.find(x=>x.type==='SET_FIELD').fieldStates.dueDate,'CANDIDATE');
 assert.equal(cap.actions.find(x=>x.type==='ADD_LABEL').state,'CANDIDATE');
 assert.equal(cap.actions.find(x=>x.type==='CLEAR_FIELD').fieldStates.assignee,'UNAVAILABLE');
 assert.equal(cap.actions.find(x=>x.type==='COPY_FIELD').state,'UNKNOWN');
 assert.equal(cap.transitions[0].state,'CANDIDATE');assert.equal(cap.transitions[1].state,'UNKNOWN');
 assert.equal(cap.actions.length,12);
});
test('no available transitions is reported unavailable, never execution permission',()=>{
 const cap=resolveIssueCapabilities(jira,'DEMO-5',{editableFieldIds:[],transitions:[]});
 assert.equal(cap.actions.find(x=>x.type==='TRANSITION_STATUS').state,'UNAVAILABLE');
 assert.ok(cap.actions.every(x=>x.state!=='CANDIDATE'));
});
test('Jira adapter only calls two official GET paths, excludes unavailable transition and respects required fields',async()=>{
 const calls=[];
 const fake=async(url,options)=>{
  calls.push({path:new URL(url).pathname,query:new URL(url).search,method:options.method});
  const data=url.includes('/editmeta')?{fields:{summary:{},duedate:{},labels:{}}}:{transitions:[
   {id:'42',to:{name:'Done'},fields:{}},
   {id:'43',to:{name:'Review'},fields:{resolution:{required:true},foo:{required:true,hasDefaultValue:true}}},
   {id:'44',to:{name:'Blocked'},isAvailable:false},
  ]};
  return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
 };
 const client=new JiraClient('test@invalid.example','DUMMY',fake);
 await assert.rejects(client.readComposerIssueMetadata(jira,'OUT-123'),/프로젝트 범위/);assert.equal(calls.length,0);
 const result=await client.readComposerIssueMetadata(jira,'DEMO-11');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.method==='GET'));
 assert.deepEqual(calls.map(x=>x.path),['/rest/api/3/issue/DEMO-11/editmeta','/rest/api/3/issue/DEMO-11/transitions']);
 assert.equal(calls[1].query,'?expand=transitions.fields');
 assert.deepEqual(result.editableFieldIds,['summary','duedate','labels']);
 assert.deepEqual(result.transitions.map(x=>({target:x.targetStatus,required:x.requiredFields})),[
  {target:'Done',required:[]},{target:'Review',required:['resolution']}]);
});
test('DEMO issue is advisory with no Jira API and no DB schema changes',()=>{
 const cap=resolveIssueCapabilities(demo,'DEMO-101',null);assert.equal(cap.actions.length,12);
 assert.equal(cap.source,'DEMO_FIXTURE');assert.equal(cap.canExecute,false);
});
test('UI includes one explicit issue lookup, cancels stale lookup and keeps catalog/legacy draft code',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 for(const id of ['composer-issue-key','composer-issue-check','composer-issue-status','composer-issue-details'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(js,/state\.issueCapabilityRequest/);assert.match(js,/state\.composerActions\[i\]=newAction\(typePicker\.value\)/);
 assert.match(js,/composerIssueCapabilities/);
 assert.match(server,/pathname==='\/api\/composed-rules\/issue-capabilities'/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
});
test('localhost DEMO GET and Jira Production Write 403, invalid key is rejected',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-issuecap-'));
 const port=18000+Math.floor(Math.random()*1000),origin=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_API_TOKEN:'',JSA_JIRA_EMAIL:''},stdio:'ignore'});
 try{
  let ready=false;
  for(let i=0;i<90;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,70));}
  assert.ok(ready);
  const query=(key)=>`${origin}/api/composed-rules/issue-capabilities?profileId=${DEMO_ID}&issueKey=${encodeURIComponent(key)}`;
  const good=await fetch(query('DEMO-101'));assert.equal(good.status,200);
  const data=await good.json();assert.equal(data.issueKey,'DEMO-101');assert.equal(data.actions.length,12);assert.equal(data.productionWritesEnabled,false);
  const wrong=await fetch(query('OUT-100'));assert.equal(wrong.status,422);
  const missing=await fetch(query('DEMO-999'));assert.equal(missing.status,404);
  const denied=await fetch(origin+'/api/production/execute',{method:'POST',headers:{origin,'x-jsa-client':'local-ui','content-type':'application/json'},body:'{}'});assert.equal(denied.status,403);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,150));rmSync(dir,{recursive:true,force:true});}
});
