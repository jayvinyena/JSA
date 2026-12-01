/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | Designer HTTP contract and no-write gate */
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';
import {defaultProfileInput} from '../dist/domain.mjs';
test('rule drafts support validation, save, reload, update, delete and cannot execute',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-draft-http-')),port=23000+Math.floor(Math.random()*4000),base=`http://127.0.0.1:${port}`;
 const processChild=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const get=path=>fetch(base+path);
 const send=(method,path,data={})=>fetch(base+path,{method,headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json','Origin':base},body:JSON.stringify(data)});
 try {
  let ready=false;for(let i=0;i<60;i++){try{if((await get('/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,60));}
  assert.ok(ready);
  const health=await (await get('/api/health')).json();assert.equal(health.productionWritesEnabled,false);assert.equal(health.ruleDraftDesigner,true);
  const schema=await (await get('/api/rule-designer/schema')).json();assert.equal(schema.executable,false);assert.equal(schema.presets.length,6);
  const profile=(await (await send('POST','/api/profiles',{...defaultProfileInput(),name:'Demo',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'DEMO'})).json()).profile;
  const data={name:'완료 후 기한 보정',profileId:profile.id,trigger:'MANUAL',match:'ALL',actionRuleId:'RULE-003',conditions:[{field:'dueDate',operator:'empty',value:''}]};
  const preview=await send('POST','/api/rule-drafts/preview',data);assert.equal(preview.status,200);assert.match((await preview.json()).preview,/초안/);
  const save=await send('POST','/api/rule-drafts',data);assert.equal(save.status,201);
  const saved=(await save.json()).draft;assert.equal(saved.status,'DRAFT');
  const list=(await (await get('/api/rule-drafts?profileId='+profile.id)).json()).drafts;assert.equal(list.length,1);
  const invalid=await send('POST','/api/rule-drafts',{...data,actionRuleId:'DELETE_JIRA'});assert.equal(invalid.status,422);
  const update=await send('PUT','/api/rule-drafts/'+saved.id,{...data,name:'수정됨'});assert.equal(update.status,200);assert.equal((await update.json()).draft.name,'수정됨');
  assert.equal((await send('POST','/api/rule-drafts/'+saved.id+'/run')).status,403);
  assert.equal((await send('POST','/api/apply',{draftId:saved.id})).status,403);
  assert.equal((await send('DELETE','/api/rule-drafts/'+saved.id)).status,200);
  assert.equal((await (await get('/api/rule-drafts?profileId='+profile.id)).json()).drafts.length,0);
 } finally {processChild.kill('SIGTERM');await new Promise(r=>setTimeout(r,130));rmSync(dir,{recursive:true,force:true});}
});
