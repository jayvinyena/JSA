/** BUILD_MARKER JSA_LOCAL_G3C12_V1_5_16_20261109 | HTTP schedule config, CSRF, real writes blocked */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {seoulClock} from '../dist/operations.mjs';
test('G3-C12 API read-only default, guarded updates, local persisted schedule, Jira writes blocked',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c12-http-'));
 const port=24000+Math.floor(Math.random()*10000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const headers={'content-type':'application/json','x-jsa-client':'local-ui','origin':origin};
 const post=async(url,obj,method='POST',withHeaders=true)=>fetch(origin+url,{method,headers:withHeaders?headers:{'content-type':'application/json'},body:JSON.stringify(obj)});
 try {
  let ready=false;for(let i=0;i<70;i++){try{const r=await fetch(origin+'/api/health');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}
  assert.ok(ready,'server must start');
  const health=await (await fetch(origin+'/api/health')).json();assert.equal(health.scheduledReadOnly,true);assert.equal(health.productionWritesEnabled,false);
  let result=await (await fetch(origin+'/api/operations/settings')).json();assert.equal(result.settings.enabled,false);assert.equal(result.settings.slackEnabled,false);assert.equal(result.slackConfigured,false);
  assert.equal((await post('/api/operations/settings',{enabled:true},'PUT',false)).status,403);
  const p={name:'A',jiraBaseUrl:'https://example.atlassian.net',projectKey:'DEMO',extraJql:'',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',doneStatuses:[],progressStatuses:[],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001']};
  const profileResp=await post('/api/profiles',p);assert.equal(profileResp.status,201);
  const id=(await profileResp.json()).profile.id;
  const now=seoulClock(new Date()),hour=(now.hour+3)%24;
  const cfg={enabled:true,profileId:id,hour,minute:17,issueLimit:1000,slackEnabled:false,notifyManual:false};
  const saved=await post('/api/operations/settings',cfg,'PUT');assert.equal(saved.status,200);
  result=await (await fetch(origin+'/api/operations/settings')).json();assert.equal(result.settings.enabled,true);assert.equal(result.settings.hour,hour);
  const enableSlack=await post('/api/operations/settings',{...cfg,slackEnabled:true},'PUT');assert.notEqual(enableSlack.status,200);
  const noWebhook=await post('/api/operations/slack-test',{});assert.notEqual(noWebhook.status,200);
  const production=await post('/api/apply',{});assert.equal(production.status,403);
  const home=await (await fetch(origin+'/')).text();assert.match(home,/예약 실행 · Slack/);assert.match(home,/READ ONLY/);
  const app=await (await fetch(origin+'/app.js')).text();assert.match(app,/ops-save/);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,140));rmSync(dir,{recursive:true,force:true});}
});
