/** BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_1_20261105 | HTTP parity acceptance, demo-only offline */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';
import {DEMO_ID} from '../dist/demo.mjs';
const csv=readFileSync(new URL('../fixtures/DEMO_CANDIDATES_SYNTHETIC.csv',import.meta.url),'utf8');
test('G3-C2 HTTP: baseline demo run, operating export comparison, persisted report & production write blocked',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c2-http-')),port=31000+Math.floor(Math.random()*3000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_DATA_DIR:dir,JSA_PORT:String(port),JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=async path=>fetch(url+path),send=async(path,body={},headers={})=>fetch(url+path,{method:'POST',headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:url,...headers},body:JSON.stringify(body)});
 try {
  let ready=false;for(let i=0;i<90;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}
  assert.ok(ready);assert.equal((await (await get('/api/health')).json()).parityComparison,true);
  const c=await send('/api/runs',{profileId:DEMO_ID,baseRules:true,issueLimit:1000});assert.equal(c.status,201);
  const run=(await c.json()).run;let final;
  for(let i=0;i<15;i++){const response=await send(`/api/runs/${run.id}/advance`);assert.equal(response.status,200);final=(await response.json()).run;if(final.status==='SUCCESS')break;}
  assert.equal(final.status,'SUCCESS');assert.equal(final.proposedCount,6);
  const bad=await send('/api/parity/compare',{localRunId:run.id,exportText:csv.replaceAll('DEMO-101','OTHER-101')});
  assert.equal(bad.status,422);
  const wrong=await send('/api/parity/compare',{localRunId:run.id,exportText:csv.replaceAll('DRY_RUN','SUCCESS')});
  assert.equal(wrong.status,422);
  const forbidden=await fetch(url+'/api/parity/compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({localRunId:run.id,exportText:csv})});
  assert.equal(forbidden.status,403);
  const compared=await send('/api/parity/compare',{localRunId:run.id,exportText:csv,confirmedScope:true});
  assert.equal(compared.status,201);const result=await compared.json();
  assert.equal(result.report.stats.MATCH,7);const sourceDay=csv.match(/\d{4}-\d{2}-\d{2}/)?.[0];const expectedGate=sourceDay===run.createdAt.slice(0,10)?'REVIEW_REQUIRED':'SCOPE_UNVERIFIED';assert.equal(result.report.gate,expectedGate);assert.equal(result.readOnly,true);
  assert.equal(result.report.triage.readiness,'DEMO_ONLY');assert.equal(result.report.triage.rules.length,6);
  assert.equal((await (await get('/api/parity/reports?localRunId='+run.id)).json()).reports.length,1);
  const saved=(await (await get('/api/parity/reports/'+result.id)).json()).report;
  assert.equal(saved.stats.MATCH,7);assert.equal(saved.triage.readiness,'DEMO_ONLY');
  assert.equal((await send('/api/apply',{runId:run.id})).status,403);
  const html=await (await get('/')).text();assert.match(html,/id="parity-input"/);assert.match(html,/id="parity-compare"/);
 } finally {child.kill('SIGTERM');await new Promise(r=>setTimeout(r,160));rmSync(dir,{recursive:true,force:true});}
});
