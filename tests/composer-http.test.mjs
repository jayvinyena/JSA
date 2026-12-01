/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | demo preview, split drafts HTTP and no-write */
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';
import {DEMO_ID} from '../dist/demo.mjs';
test('HTTP demo project, legacy condition drafts and new rule composer remain isolated',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-composer-http-')),port=25000+Math.floor(Math.random()*2000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_DATA_DIR:dir,JSA_PORT:String(port),JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=async path=>fetch(url+path);
 const send=async(method,path,body={})=>fetch(url+path,{method,headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:url},body:JSON.stringify(body)});
 try{
  let ok=false;for(let i=0;i<80;i++){try{if((await get('/api/health')).ok){ok=true;break;}}catch{}await new Promise(r=>setTimeout(r,55));}assert.ok(ok);
  const health=await (await get('/api/health')).json();assert.equal(health.composedRuleDesigner,true);assert.equal(health.productionWritesEnabled,false);
  const projects=(await (await get('/api/profiles')).json()).profiles;
  assert.equal(projects.filter(p=>p.sourceMode==='DEMO').length,1);
  const fixtures=(await (await get('/api/demo/issues')).json());assert.equal(fixtures.issues.length,8);assert.equal(fixtures.jiraWrites,0);
  assert.equal((await send('POST','/api/connection-test',{profileId:DEMO_ID})).status,422);
  assert.equal((await send('POST','/api/inspect',{profileId:DEMO_ID,limit:10})).status,422);
  assert.equal((await send('POST','/api/runs',{profileId:DEMO_ID})).status,422);
  assert.equal((await send('DELETE','/api/profiles/'+DEMO_ID)).status,422);
  const data={profileId:DEMO_ID,name:'완료 일감 검수 표시',trigger:'MANUAL',match:'ALL',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'}]};
  const preview=await send('POST','/api/composed-rules/preview',data);assert.equal(preview.status,200);
  const body=await preview.json();assert.equal(body.demoResult.matchCount,3);assert.equal(body.executable,false);
  const save=await send('POST','/api/composed-rules',data);assert.equal(save.status,201);const saved=(await save.json()).draft;
  assert.equal((await (await get('/api/composed-rules?profileId='+DEMO_ID)).json()).drafts.length,1);
  assert.equal((await (await get('/api/rule-drafts?profileId='+DEMO_ID)).json()).drafts.length,0);
  const legacy=await send('POST','/api/rule-drafts',{profileId:DEMO_ID,name:'기존 조건',trigger:'SCHEDULED',match:'ALL',conditions:[],actionRuleId:'RULE-001'});assert.equal(legacy.status,201);
  assert.equal((await (await get('/api/rule-drafts?profileId='+DEMO_ID)).json()).drafts.length,1);
  const updated=await send('PUT','/api/composed-rules/'+saved.id,{...data,name:'검수 표시 수정',actions:[{type:'ADD_LABEL',value:'ready'}]});assert.equal(updated.status,200);
  assert.equal((await send('POST','/api/composed-rules/preview',{...data,actions:[{type:'EXEC_JS',value:'process.exit(1)'}]})).status,422);
  assert.equal((await send('POST','/api/apply',{draftId:saved.id})).status,403);
  const html=await (await get('/')).text();assert.match(html,/data-tab="automation"[^>]*>[\s\S]*?규칙</);assert.match(html,/data-automation-switch="conditions"/);assert.match(html,/data-automation-switch="composer"/);
  assert.equal((await send('DELETE','/api/composed-rules/'+saved.id)).status,200);
  assert.equal((await (await get('/api/composed-rules?profileId='+DEMO_ID)).json()).drafts.length,0);
 } finally {child.kill('SIGTERM');await new Promise(r=>setTimeout(r,160));rmSync(dir,{recursive:true,force:true});}
});
