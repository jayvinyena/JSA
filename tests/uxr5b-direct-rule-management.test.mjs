/** UX-R5-B: explicit local rule activation, rule-specific editor and Dry Run navigation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/app.js'),html=read('public/index.html'),server=read('src/server.mts'),store=read('src/store.mts');
const section=(a,b)=>{const x=js.indexOf(a),y=js.indexOf(b,x+1);assert.ok(x>=0&&y>x,a);return js.slice(x,y)};
test('R5B actions expose one toggle per canonical rule and an explicit save/cancel surface',()=>{
 for(const id of ['uxr5b-pending','uxr5b-save','uxr5b-cancel','uxr5b-feedback'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 const render=section('function renderBaseRuleOverview(){','function renderBaseRulePendingControls(){');
 assert.match(render,/toggle\.type='checkbox'/);assert.match(render,/toggle\.disabled=!p\|\|!savedIds\|\|p\.sourceMode==='DEMO'/);
 assert.match(render,/openBaseRuleCondition\(rule\.id\)/);assert.match(render,/prepareBaseRuleDryRun\(\)/);
 const nav=section('function openBaseRuleCondition(ruleId){',"$('rule-new').addEventListener('click'");
 assert.match(nav,/openExistingDraft\('conditions',draft\)/);assert.match(nav,/openAutomationEditor\('conditions'\)/);
 assert.match(nav,/state\.dryRulePreference='__BASE__'/);assert.match(nav,/prepareNewDryRun\(\)/);
 assert.doesNotMatch(nav,/\/api\/production\/execute|advanceSelected\(|dry-create\.click\(/);
});
test('R5B local save path accepts only rule list, preserves other fields and checks optimistic version',()=>{
 assert.match(server,/method==='PATCH'/);assert.match(server,/db\.updateEnabledRules/);
 assert.match(store,/WHERE id=\? AND updated_at=\?/);
 assert.match(store,/JSON\.stringify\(\{\.\.\.data,enabledRules\}\)/);
 assert.match(js,/expectedUpdatedAt:pending\.updatedAt/);
 assert.match(js,/confirmDiscardBaseRulePending/);
});
test('R5B narrow HTTP API: explicit PATCH, conflict, DEMO guard, field preservation, no Jira writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-uxr5b-')),port=22000+Math.floor(Math.random()*17000),origin=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_API_TOKEN:'',JSA_JIRA_EMAIL:''},stdio:'ignore'});
 const req=async(path,method='GET',data=null)=>fetch(origin+path,{method,headers:{'Content-Type':'application/json','X-JSA-Client':'local-ui'},...(data?{body:JSON.stringify(data)}:{})});
 try{
  let ready=false;
  for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,55));}
  assert.ok(ready,'server ready');
  const baseline=await (await req('/api/profiles')).json();
  const demo=baseline.profiles.find(p=>p.sourceMode==='DEMO');assert.ok(demo);
  const data={...baseline.defaults,name:'UX-R5B TEST',projectKey:'ABC',jiraBaseUrl:'https://test.atlassian.net',extraJql:'statusCategory != Done'};
  const created=await req('/api/profiles','POST',data);assert.equal(created.status,201);
  const {profile:p}=await created.json();
  const path=`/api/profiles/${p.id}/enabled-rules`;
  let r=await req(path,'PATCH',{enabledRules:['RULE-001','RULE-005'],expectedUpdatedAt:p.updatedAt});assert.equal(r.status,200);
  const after=(await r.json()).profile;
  assert.deepEqual(after.enabledRules,['RULE-001','RULE-005']);assert.equal(after.extraJql,'statusCategory != Done');
  assert.equal(after.projectKey,'ABC');assert.equal(after.name,'UX-R5B TEST');
  r=await req(path,'PATCH',{enabledRules:['RULE-006'],expectedUpdatedAt:p.updatedAt});assert.equal(r.status,409,'stale change blocked');
  r=await req(path,'PATCH',{enabledRules:['RULE-999'],expectedUpdatedAt:after.updatedAt});assert.equal(r.status,422);
  r=await req(path,'PATCH',{enabledRules:['RULE-001','RULE-001'],expectedUpdatedAt:after.updatedAt});assert.equal(r.status,422);
  r=await req(`/api/profiles/${demo.id}/enabled-rules`,'PATCH',{enabledRules:['RULE-005'],expectedUpdatedAt:demo.updatedAt});assert.equal(r.status,403);
  r=await req(path,'PATCH',{enabledRules:[],expectedUpdatedAt:after.updatedAt});assert.equal(r.status,200,'all rules may be disabled');
  assert.equal((await req('/api/production/execute','POST',{})).status,403,'Jira production write disabled');
  const {profiles}=await (await req('/api/profiles')).json();
  const saved=profiles.find(x=>x.id===p.id);assert.deepEqual(saved.enabledRules,[]);assert.equal(saved.extraJql,data.extraJql);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,90));rmSync(dir,{recursive:true,force:true});}
});
