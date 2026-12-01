/** BUILD_MARKER: JSA_LOCAL_G3C4_V1_5_5_20261105 */
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';import {request} from 'node:http';
test('localhost app health, profile persist, CSRF and production-write guard',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-http-'));const port=19500+Math.floor(Math.random()*4000);const origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 try{
  let ready=false;for(let i=0;i<60;i++){try{const res=await fetch(origin+'/api/health');if(res.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,75));}assert.ok(ready,'server start');
  const h=await (await fetch(origin+'/api/health')).json();assert.equal(h.mode,'G3_READ_ONLY');assert.equal(h.buildMarker,'JSA_LOCAL_UXR5C_V1_5_88_20261201');
  const data={name:'A',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'DEMO',extraJql:'',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',doneStatuses:[],progressStatuses:[],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001']};
  const denied=await fetch(origin+'/api/profiles',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});assert.equal(denied.status,403);
  const created=await fetch(origin+'/api/profiles',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui','origin':origin},body:JSON.stringify(data)});assert.equal(created.status,201);
  const profile=(await created.json()).profile;const profiles=(await (await fetch(origin+'/api/profiles')).json()).profiles;assert.ok(profiles.some(p=>p.id===profile.id));
  const apply=await fetch(origin+'/api/apply',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui','origin':origin},body:'{}'});assert.equal(apply.status,403);
  const staticRes=await fetch(origin+'/');assert.equal(staticRes.status,200);assert.match(await staticRes.text(),/READ ONLY/);
  const badHostStatus=await new Promise((resolve,reject)=>{const r=request({hostname:'127.0.0.1',port,path:'/api/health',headers:{Host:'127.0.0.2:'+port}},res=>{res.resume();resolve(res.statusCode);});r.on('error',reject);r.end();});assert.equal(badHostStatus,403);
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,140));rmSync(dir,{recursive:true,force:true});}
});
