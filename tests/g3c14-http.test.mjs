/** BUILD_MARKER: JSA_LOCAL_G3C14_V1_5_18_20261109 | HTTP read-only release precheck and write denial */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';

test('G3-C14 API blocks production writes and reports DEMO precheck as ineligible',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c14-http-'));
 const port=25000+Math.floor(Math.random()*7000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const headers={'content-type':'application/json','x-jsa-client':'local-ui','origin':origin};
 try {
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,40));}
  assert.ok(ready,'localhost server should start');
  const status=await (await fetch(origin+'/api/production/status')).json();
  assert.equal(status.productionWritesEnabled,false);assert.equal(status.readyForProduction,false);
  const apply=await fetch(origin+'/api/production/execute',{method:'POST',headers,body:JSON.stringify({approve:true})});
  assert.equal(apply.status,403);assert.equal((await apply.json()).productionWritesEnabled,false);
  assert.equal((await fetch(origin+'/api/production/execute',{method:'POST',headers,body:'{}'})).status,403);
  const profiles=await (await fetch(origin+'/api/profiles')).json();const demo=profiles.profiles.find(p=>p.sourceMode==='DEMO');assert.ok(demo);
  const create=await fetch(origin+'/api/runs',{method:'POST',headers,body:JSON.stringify({profileId:demo.id,baseRules:true,issueLimit:100})});
  assert.equal(create.status,201);const newRun=(await create.json()).run;
  const result=await (await fetch(origin+`/api/runs/${newRun.id}/release-precheck`)).json();
  assert.equal(result.gate,'G3C14_INPUT_BLOCKED');assert.equal(result.readOnly,true);assert.equal(result.approvalGranted,false);
  assert.ok(result.checks.some(x=>x.code==='LIVE_SOURCE'&&x.status==='BLOCK'));
  assert.ok(result.checks.some(x=>x.code==='RUN_COMPLETE'&&x.status==='BLOCK'));
  assert.equal(result.candidateFingerprint.length,64);
  const live=await fetch(origin+`/api/runs/${newRun.id}/live-recheck`,{method:'POST',headers,body:'{}'});
  assert.equal(live.status,422,'DEMO/unfinished run cannot fetch live Jira candidates');
  const blocked=await live.json();assert.equal(blocked.productionWritesEnabled,false);assert.equal(blocked.precheck.gate,'G3C14_INPUT_BLOCKED');
  assert.equal((await fetch(origin+'/api/production/status')).status,200);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,150));rmSync(dir,{recursive:true,force:true});}
});
