/** BUILD_MARKER: JSA_LOCAL_G3C5_V1_5_6_20261106 | durable steps, milestone scope and observable UI */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {buildScopedJql,validateProfile,defaultProfileInput} from '../dist/domain.mjs';
import {JiraClient} from '../dist/jira.mjs';
import {Store} from '../dist/store.mjs';

const base={...defaultProfileInput(),name:'DEMO',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net'};
test('milestone scope opt-in; old profiles preserve project JQL; exact versions and custom fields',()=>{
 const old=validateProfile({...base,targetMilestone:'M4',scopeToMilestone:false});
 assert.equal(buildScopedJql(old),'project = "DEMO" ORDER BY key ASC');
 const selected=validateProfile({...base,targetMilestone:'M4 (Pre-Production)',scopeToMilestone:true,extraJql:'statusCategory != Done'});
 assert.equal(buildScopedJql(selected),'project = "DEMO" AND (statusCategory != Done) AND (fixVersion = "M4 (Pre-Production)") ORDER BY key ASC');
 assert.equal(buildScopedJql({...selected,milestoneField:'customfield_12345'}),'project = "DEMO" AND (statusCategory != Done) AND (cf[12345] = "M4 (Pre-Production)") ORDER BY key ASC');
 assert.throws(()=>validateProfile({...base,scopeToMilestone:true,targetMilestone:''}),/정확한 수정 버전 이름/);
});
test('scoped Jira query does not shrink full-project context',async()=>{
 const calls=[];const fetcher=async (_url,options)=>{calls.push(JSON.parse(options.body));return {ok:true,status:200,json:async()=>({issues:[],isLast:true})};};
 const jira=new JiraClient('test@example.org','fake-token',fetcher);
 const profile=validateProfile({...base,targetMilestone:'M4 (Pre-Production)',scopeToMilestone:true});
 await jira.fetchIssuePage(profile,null,5,false);
 await jira.fetchIssuePage(profile,null,5,true);
 assert.match(calls[0].jql,/fixVersion = "M4 \(Pre-Production\)"/);
 assert.doesNotMatch(calls[1].jql,/fixVersion/);
 assert.equal(calls[0].maxResults,5);
});
test('previous in-flight run reopens PAUSED with visible interruption reason',()=>{
 const path=mkdtempSync(join(tmpdir(),'jsa-g3c5-restart-'));
 try{
  let db=new Store(path),profile=db.createProfile(validateProfile(base));
  const run=db.createDryRun(profile,100);db.claimRun(run.id);db.close();
  db=new Store(path);const recovered=db.getRun(run.id);
  assert.equal(recovered.status,'PAUSED');assert.match(recovered.lastError,/이전 서버 종료/);
  db.close();
 }finally{rmSync(path,{force:true,recursive:true});}
});
test('Dry Run UI has inline progress and user stop control',()=>{
 const ui=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(ui,/function setRunProgress\(/);assert.match(ui,/steps%10===0/);
 assert.match(ui,/stopRequested/);assert.match(html,/id="dry-stop-auto"/);
 assert.match(html,/id="p-scope-milestone"/);assert.match(html,/id="dry-progress"/);
});
test('local event log records each durable step without credential contents',async()=>{
 const path=mkdtempSync(join(tmpdir(),'jsa-g3c5-log-'));
 const port=34400+Math.floor(Math.random()*4000),url=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:path,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const send=(route,payload)=>fetch(url+route,{method:'POST',headers:{'Content-Type':'application/json','X-JSA-Client':'local-ui',Origin:url},body:JSON.stringify(payload)});
 try{
  let live=false;for(let i=0;i<80;i++){try{const r=await fetch(url+'/api/health');if(r.ok){live=true;break;}}catch{}await new Promise(r=>setTimeout(r,40));}
  assert.ok(live);
  const {profiles}=await (await fetch(url+'/api/profiles')).json();
  const demo=profiles.find(p=>p.sourceMode==='DEMO');assert.ok(demo);
  const created=await send('/api/runs',{profileId:demo.id,baseRules:true,issueLimit:100});assert.equal(created.status,201);
  const {run}=await created.json();
  const step=await send(`/api/runs/${run.id}/advance`,{});assert.equal(step.status,200);
  const log=join(path,'logs','dryrun_events.jsonl');assert.ok(existsSync(log));
  const events=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(events[0].event,'CREATED');assert.equal(events[1].event,'STEP_OK');
  assert.ok(events[1].durationMs>=0);assert.equal(events[1].runId,run.id);
  assert.ok(!readFileSync(log,'utf8').includes('fake-token'));
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,100));rmSync(path,{force:true,recursive:true});}
});
