/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | G3 demo HTTP + no Jira writes */
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';
import {DEMO_ID} from '../dist/demo.mjs';
test('HTTP: G3 demo full candidate Dry Run, separate condition editor, no production writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3-http-')),port=29000+Math.floor(Math.random()*1000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_DATA_DIR:dir,JSA_PORT:String(port),JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=async path=>fetch(url+path),send=async(method,path,body={})=>fetch(url+path,{method,headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:url},body:JSON.stringify(body)});
 try{
  let ready=false;for(let i=0;i<100;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,40));}assert.ok(ready);
  const h=await (await get('/api/health')).json();assert.equal(h.mode,'G3_READ_ONLY');assert.equal(h.productionWritesEnabled,false);
  const rule={profileId:DEMO_ID,name:'완료 검수',trigger:'MANUAL',match:'ALL',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'}]};
  const newDraft=await send('POST','/api/composed-rules',rule);assert.equal(newDraft.status,201);const saved=(await newDraft.json()).draft;
  assert.equal((await send('POST','/api/runs',{profileId:DEMO_ID})).status,422);
  const created=await send('POST','/api/runs',{profileId:DEMO_ID,ruleDraftId:saved.id,issueLimit:100});assert.equal(created.status,201);
  const run=(await created.json()).run;assert.equal(run.runKind,'RULE_EVAL');assert.equal(run.referenceDate.length,10);
  let result;for(let i=0;i<10;i++){result=await (await send('POST',`/api/runs/${run.id}/advance`)).json();if(result.run.status==='SUCCESS')break;}
  assert.equal(result.run.status,'SUCCESS');assert.equal(result.run.issueCount,8);assert.equal(result.run.proposedCount,3);
  const detail=await (await get(`/api/runs/${run.id}`)).json();assert.equal(detail.predictedActionCount,3);
  assert.ok(detail.evaluations.some(e=>e.outcome==='PROPOSED'));
  assert.ok(detail.evaluations.some(e=>e.code==='CONDITION_NOT_MATCHED'));
  assert.equal((await (await get('/api/rule-drafts?profileId='+DEMO_ID)).json()).drafts.length,0);
  assert.equal((await send('POST','/api/apply',{id:run.id})).status,403);
  const html=await (await get('/')).text();assert.match(html,/data-tab="automation"[^>]*>[\s\S]*?규칙</);assert.match(html,/data-automation-switch="conditions"/);assert.match(html,/data-automation-switch="composer"/);
  assert.match(html,/id="dry-eval-rows"/);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,130));rmSync(dir,{recursive:true,force:true});}
});
