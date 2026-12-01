/** BUILD_MARKER: JSA_LOCAL_G3C16F_V1_5_31_20261110 | focused read-only capability discovery */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {resolveProjectCapabilities} from '../dist/action-capabilities.mjs';
import {JiraClient} from '../dist/jira.mjs';
import {DEMO_ID} from '../dist/demo.mjs';

const demo={id:DEMO_ID,sourceMode:'DEMO',projectKey:'DEMO',jiraBaseUrl:'local://demo',startDateField:'customfield_10015',dueDateField:'duedate'};
const jira={...demo,id:'aaaaaaaa-2222-4333-8444-555555555555',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://team.atlassian.net'};
const meta={fieldIds:['summary','priority','labels','components','duedate'],components:['UI'],statuses:['To Do','Done']};

test('DEMO computes static 12-action advisory catalog without Jira data',()=>{
 const r=resolveProjectCapabilities(demo);assert.equal(r.source,'DEMO_FIXTURE');assert.equal(r.actions.length,12);
 assert.ok(r.actions.every(a=>a.state==='CANDIDATE'));assert.equal(r.canExecute,false);assert.equal(r.productionWritesEnabled,false);
});
test('Jira global field presence is NOT authorization; absent start and assignee safely reported',()=>{
 const result=resolveProjectCapabilities(jira,meta);
 assert.equal(result.source,'JIRA_READ_ONLY');assert.equal(result.actions.length,12);
 assert.equal(result.actions.find(a=>a.type==='TRANSITION_STATUS').state,'UNKNOWN');
 assert.equal(result.actions.find(a=>a.type==='SET_FIELD').fieldStates.startDate,'UNAVAILABLE');
 assert.equal(result.actions.find(a=>a.type==='SET_FIELD').fieldStates.dueDate,'CANDIDATE');
 assert.equal(result.actions.find(a=>a.type==='CLEAR_FIELD').fieldStates.assignee,'UNAVAILABLE');
 assert.equal(result.actions.find(a=>a.type==='ADD_COMPONENT').state,'CANDIDATE');
 assert.match(result.note,/편집 권한을 뜻하지 않습니다/);assert.equal(result.canExecute,false);
 assert.throws(()=>resolveProjectCapabilities(jira,null),/메타데이터/);
});
test('JiraClient metadata discovery sends precisely three GETs and zero mutations',async()=>{
 const urls=[];
 const fetcher=async(url,options)=>{
  urls.push({path:new URL(url).pathname,method:options.method});
  const path=new URL(url).pathname;
  const value=path.endsWith('/field')?[{id:'labels'},{id:'duedate'}]:path.endsWith('/components')?[{name:'UI'}]:path.endsWith('/statuses')?[{statuses:[{name:'To Do'},{name:'Done'}]}]:null;
  if(!value)throw new Error('Unexpected request');
  return new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const client=new JiraClient('user@example.com','DUMMY',fetcher);
 const data=await client.readComposerProjectMetadata(jira);
 assert.deepEqual(data.fieldIds,['labels','duedate']);assert.deepEqual(data.components,['UI']);assert.deepEqual(data.statuses,['To Do','Done']);
 assert.equal(urls.length,3);assert.ok(urls.every(x=>x.method==='GET'));
 assert.ok(urls.every(x=>x.path.includes('/rest/api/3/')));
});
test('UI only presents advice and retains all 12 individual action choices and draft schema',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 for(const id of ['composer-capability-summary','composer-capability-refresh','composer-capability-details'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(js,/loadComposerCapabilities\(\)/);assert.match(js,/state\.composerActions\[i\]=newAction\(typePicker\.value\)/);
 assert.match(js,/composerCapabilities\?\.actions/);
 assert.match(server,/pathname==='\/api\/composed-rules\/capabilities'/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);assert.match(server,/writeJson\(res,403/);
});
test('localhost HTTP DEMO capability query succeeds and Jira production execute is denied',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-cap-'));
 const port=20000+Math.floor(Math.random()*1500),origin=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_API_TOKEN:'',JSA_JIRA_EMAIL:''},stdio:'ignore'});
 try{
  let ready=false;for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}assert.ok(ready);
  const res=await fetch(`${origin}/api/composed-rules/capabilities?profileId=${DEMO_ID}`);assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.actions.length,12);assert.equal(data.source,'DEMO_FIXTURE');assert.equal(data.productionWritesEnabled,false);
  const reject=await fetch(origin+'/api/production/execute',{method:'POST',headers:{'x-jsa-client':'local-ui','content-type':'application/json',origin},body:'{}'});
  assert.equal(reject.status,403);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,120));rmSync(dir,{recursive:true,force:true});}
});
