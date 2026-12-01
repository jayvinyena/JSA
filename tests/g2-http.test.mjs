/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | G2 local HTTP endpoints and write gate */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const profile={name:'Demo',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'ABC',extraJql:'',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001']};
test('G2 creates and cancels durable read-only runs; second run blocked while active; Jira apply forbidden',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g2-http-')), port=20000+Math.floor(Math.random()*3000);
 const base=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{
  cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,
  JSA_JIRA_EMAIL:'test@example.com',JSA_JIRA_API_TOKEN:'fake-not-used'},stdio:'ignore'});
 const get=(path)=>fetch(base+path);
 const post=(path,data={})=>fetch(base+path,{method:'POST',headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json','Origin':base},body:JSON.stringify(data)});
 try {
  let ready=false;for(let i=0;i<80;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,60));}
  assert.ok(ready,'server started');
  const h=await (await get('/api/health')).json();assert.equal(h.productionWritesEnabled,false);assert.equal(h.checkpointSupported,true);
  const created=await post('/api/profiles',profile);assert.equal(created.status,201);
  const p=(await created.json()).profile;
  const first=await post('/api/runs',{profileId:p.id,issueLimit:100});assert.equal(first.status,201);
  const r=(await first.json()).run;assert.equal(r.status,'PAUSED');
  const second=await post('/api/runs',{profileId:p.id});assert.equal(second.status,409);
  const detail=await (await get(`/api/runs/${r.id}`)).json();assert.equal(detail.readOnly,true);assert.equal(detail.predictedActionCount,0);
  assert.equal((await post('/api/apply',{runId:r.id})).status,403);
  assert.equal((await post('/api/runs/'+r.id+'/cancel')).status,200);
  const runAgain=await post('/api/runs',{profileId:p.id,issueLimit:10});assert.equal(runAgain.status,201);
  const list=await (await get('/api/runs')).json();assert.equal(list.runs.length,2);
  assert.equal((await post('/api/runs/'+(await runAgain.json()).run.id+'/cancel')).status,200);
 }finally {child.kill('SIGTERM');await new Promise(r=>setTimeout(r,110));rmSync(dir,{recursive:true,force:true});}
});
