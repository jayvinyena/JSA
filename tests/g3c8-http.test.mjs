/** BUILD_MARKER: JSA_LOCAL_G3C11_V1_5_15_20261109 | localhost account route safety */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {spawn} from 'node:child_process';
test('G3-C8 GET metadata / CSRF / input validation / production writes still forbidden',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-acc-http-')),port=19040+Math.floor(Math.random()*2000),origin=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_API_TOKEN:'',JSA_JIRA_EMAIL:''},stdio:'ignore'});
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,70));}assert.ok(ready);
  const health=await (await fetch(origin+'/api/health')).json();assert.equal(health.buildMarker,'JSA_LOCAL_UXR5C_V1_5_88_20261201');assert.equal(health.productionWritesEnabled,false);
  const ac=await (await fetch(origin+'/api/accounts')).json();assert.deepEqual(ac.accounts,[]);
  const valid={name:'x',siteUrl:'https://team.atlassian.net',email:'x@example.com',authMode:'classic',cloudId:'',token:'DUMMY'};
  const req=(body,headers={})=>fetch(origin+'/api/accounts',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui',...headers},body:JSON.stringify(body)});
  assert.equal((await req(valid)).status,403);
  assert.equal((await req({...valid,siteUrl:'https://evil.test'},{origin})).status,422);
  if(process.platform!=='win32')assert.equal((await req(valid,{origin})).status,422);
  assert.equal((await fetch(origin+'/api/jira/apply',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui',origin},body:'{}'})).status,403);
  const html=await (await fetch(origin+'/')).text();assert.match(html,/data-panel="accounts"/);assert.match(html,/id="p-account"/);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,100));rmSync(dir,{recursive:true,force:true})}
});
