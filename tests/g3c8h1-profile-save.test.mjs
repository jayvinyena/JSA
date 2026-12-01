/** BUILD_MARKER: JSA_LOCAL_G3C8H1_V1_5_10_20261106 | Account-owned Jira URL and visible save results */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {Store} from '../dist/store.mjs';
import {defaultProfileInput} from '../dist/domain.mjs';

const root=new URL('..',import.meta.url);
const ui=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');

test('G3-C8H1 profile UI: account-owned URL, legacy-only URL field, contextual save feedback',()=>{
 assert.match(html,/id="p-site-info"/);
 assert.match(html,/id="p-url-row"/);
 assert.match(html,/id="profile-save-feedback"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(ui,/state\.accounts\.forEach\(a=>addOption\(select,a\.id/);
 assert.match(ui,/\$\('p-url-row'\)\.hidden=linked/);
 assert.match(ui,/\$\('p-url'\)\.required=!linked/);
 assert.match(ui,/if\(linked\)d\.jiraBaseUrl=linked\.siteUrl/);
 for(const flag of ['저장 완료 ·','저장 실패 ·','프로필을 저장하고 있습니다','입력 오류 ·'])assert.ok(ui.includes(flag),flag);
});

test('G3-C8H1 profile API: linked URL derived from account; mismatch rejected; legacy URL preserved',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c8h1-'));
 const db=new Store(dir);
 const mk=(name,site)=>{
   const ref=randomUUID();mkdirSync(join(dir,'credentials'),{recursive:true});writeFileSync(join(dir,'credentials',ref+'.dpapi'),'DUMMY_NO_SECRET');
   return db.createAccount({name,siteUrl:site,email:'test@example.com',authMode:'classic',cloudId:''},ref);
 };
 const a=mk('Team A','https://team-a.atlassian.net');
 const b=mk('Team B','https://team-b.atlassian.net');
 db.close();
 const port=19100+Math.floor(Math.random()*1500),origin=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['dist/server.mjs'],{cwd:root,env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_API_TOKEN:'',JSA_JIRA_EMAIL:''},stdio:'ignore'});
 const request=async(path,method,body)=>{const r=await fetch(origin+path,{method,headers:{'x-jsa-client':'local-ui','content-type':'application/json',origin},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
 try{
  let up=false;for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){up=true;break}}catch{}await new Promise(r=>setTimeout(r,70))};assert.ok(up,'Server startup');
  const input={...defaultProfileInput(),name:'A 프로젝트',projectKey:'AAAA',accountId:a.id};
  delete input.jiraBaseUrl; // A URL is not entered separately in the profile.
  const created=await request('/api/profiles','POST',input);
  assert.equal(created.status,201,JSON.stringify(created.data));
  assert.equal(created.data.profile.jiraBaseUrl,'https://team-a.atlassian.net');
  const id=created.data.profile.id;
  const legacy=await request('/api/profiles','POST',{...defaultProfileInput(),name:'Legacy',projectKey:'BBBB',jiraBaseUrl:'https://legacy.atlassian.net'});
  assert.equal(legacy.status,201,JSON.stringify(legacy.data));
  assert.equal(legacy.data.profile.jiraBaseUrl,'https://legacy.atlassian.net');
  const mismatch=await request('/api/profiles/'+id,'PUT',{...input,jiraBaseUrl:'https://evil.atlassian.net'});
  assert.equal(mismatch.status,422,JSON.stringify(mismatch.data));
  assert.match(mismatch.data.error,/계정의 사이트/);
  const change=await request('/api/profiles/'+id,'PUT',{...input,name:'B 프로젝트',accountId:b.id});
  assert.equal(change.status,200,JSON.stringify(change.data));
  assert.equal(change.data.profile.jiraBaseUrl,'https://team-b.atlassian.net');
  const invalid=await request('/api/profiles','POST',{...input,accountId:randomUUID(),projectKey:'CCCC'});
  assert.equal(invalid.status,422);
  const all=await (await fetch(origin+'/api/profiles')).json();
  assert.equal(all.profiles.find(x=>x.id===id).jiraBaseUrl,'https://team-b.atlassian.net');
  assert.equal(all.profiles.find(x=>x.id===legacy.data.profile.id).jiraBaseUrl,'https://legacy.atlassian.net');
  const health=await (await fetch(origin+'/api/health')).json();
  assert.equal(health.productionWritesEnabled,false);
 }finally{proc.kill('SIGTERM');await new Promise(r=>setTimeout(r,100));rmSync(dir,{recursive:true,force:true})}
});
