/** BUILD_MARKER: JSA_LOCAL_G3C7_V1_5_8_20261106 | localhost API evidence gate acceptance */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {DEMO_ID} from '../dist/demo.mjs';

test('G3-C7 localhost precheck and compare are read-only; DEMO/operating APPLY fail closed',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c7-')), port=33000+Math.floor(Math.random()*1500), base=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_DATA_DIR:dir,JSA_PORT:String(port),JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=path=>fetch(base+path);
 const send=(path,payload)=>fetch(base+path,{method:'POST',headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:base},body:JSON.stringify(payload)});
 try {
  let ready=false;for(let i=0;i<100;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,40));}
  assert.equal(ready,true);
  const health=await (await get('/api/health')).json();assert.equal(health.g3c7EvidenceGate,true);assert.equal(health.productionWritesEnabled,false);
  const c=await send('/api/runs',{profileId:DEMO_ID,baseRules:true,issueLimit:1000});assert.equal(c.status,201);
  const run=(await c.json()).run;let finished;
  for(let i=0;i<15;i++){finished=(await (await send(`/api/runs/${run.id}/advance`,{})).json()).run;if(finished.status==='SUCCESS')break;}
  assert.equal(finished.status,'SUCCESS');
  const meta={runId:'ops-synthetic',site:'local://demo',project:'DEMO',mode:'APPLY',jql:'project = "DEMO" ORDER BY key ASC',targetMilestone:'M4 (Pre-Production)',milestoneField:'fixVersions',milestoneScoped:false,runComplete:true,truncated:false,profileChangedAfterRun:false,scopeOk:true,milestoneScopeOk:true,artPreworkIncluded:false,enabledRules:['RULE-001'],disabledRules:['RULE-002','RULE-003','RULE-004','RULE-005','RULE-006'],startDateField:'customfield_10015',dueDateField:'duedate',doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],issueCount:8,issueLimit:1000};
  const row='run_id,issue_key,rule_id,action_type,target_value,status\nops-synthetic,DEMO-101,RULE-001,STATUS_TRANSITION,Done,SUCCESS\n';
  const body={localRunId:run.id,operatingMeta:meta,exportText:row,confirmedScope:true};
  const noClient=await fetch(base+'/api/parity/g3c7/precheck',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(noClient.status,403);
  const p=await send('/api/parity/g3c7/precheck',body);assert.equal(p.status,200);const pre=(await p.json()).evidence;assert.equal(pre.gate,'G3C7_INPUT_BLOCKED');assert.ok(pre.checks.some(x=>x.code==='OPS_MODE'&&x.status==='BLOCK'));
  const q=await send('/api/parity/g3c7/compare',body);assert.equal(q.status,200);const blocked=await q.json();assert.equal(blocked.blocked,true);assert.equal(blocked.productionWritesEnabled,false);
  const history=(await (await get('/api/parity/reports?localRunId='+run.id)).json()).reports;assert.equal(history.length,0);
  assert.equal((await send('/api/apply',{runId:run.id})).status,403);
  const html=await (await get('/')).text();assert.match(html,/id="g3c7-operating-meta"/);assert.match(html,/id="g3c7-precheck"/);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,150));rmSync(dir,{force:true,recursive:true});}
});
