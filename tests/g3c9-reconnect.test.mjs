/** BUILD_MARKER: JSA_LOCAL_G3C9_V1_5_11_20261106 | Focused account reconnect / rotation / connection feedback tests */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../dist/store.mjs';
import {AccountService} from '../dist/account-service.mjs';
import {defaultProfileInput} from '../dist/domain.mjs';
class MockVault {
  data=new Map();
  has(id){return this.data.has(id)}
  async save(id,token){this.data.set(id,token)}
  async load(id){if(!this.has(id))throw new Error('missing token');return this.data.get(id)}
  async remove(id){this.data.delete(id)}
}
const input=(overrides={})=>({name:'개발용 연결',siteUrl:'https://team.atlassian.net',email:'tester@example.com',authMode:'classic',cloudId:'',token:'MOCK_TOKEN_ONLY',...overrides});
const profile=a=>({...defaultProfileInput(),id:'profile-id',accountId:a.id,name:'범용성 테스트',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:a.siteUrl});
const harness=()=>{const dir=mkdtempSync(join(tmpdir(),'jsa-g3c9-'));const db=new Store(dir);const vault=new MockVault();return {dir,db,vault,svc:new AccountService(db,vault),clean(){db.close();rmSync(dir,{recursive:true,force:true})}}};

test('G3-C9 paused run prevents token and identity changes but allows display-name edit',async()=>{
 const h=harness();try{
   const a=await h.svc.create(input());const p=h.db.createProfile(profile(a));
   const run=h.db.createDryRun(p,10);
   const oldRef=h.db.getAccount(a.id).credentialRef;
   await assert.rejects(()=>h.svc.update(a.id,input({token:'MOCK_NEW_TOKEN'})),/완료 또는 취소/);
   await assert.rejects(()=>h.svc.update(a.id,input({email:'another@example.com',token:'MOCK_NEW_TOKEN'})),/완료 또는 취소/);
   assert.equal(h.db.getAccount(a.id).credentialRef,oldRef);assert.equal(h.vault.data.size,1);
   await h.svc.update(a.id,input({name:'이름 변경만',token:''}));
   assert.equal(h.db.getAccount(a.id).name,'이름 변경만');
   h.db.claimRun(run.id);
   await assert.rejects(()=>h.svc.update(a.id,input({token:'NEW_WHILE_RUNNING'})),/완료 또는 취소/);
   h.db.pauseRun(run.id);h.db.cancelRun(run.id);
   await h.svc.update(a.id,input({name:'이름 변경만',token:'AFTER_CANCEL_TOKEN'}));
   assert.equal(h.vault.data.size,1);assert.equal(h.vault.data.get(h.db.getAccount(a.id).credentialRef),'AFTER_CANCEL_TOKEN');
 }finally{h.clean()}
});

test('G3-C9 new server service reloads saved account binding after restart without credentials in SQLite',async()=>{
 const h=harness();const originalFetch=globalThis.fetch;
 try{
  const a=await h.svc.create(input());
  const p=h.db.createProfile(profile(a));
  h.db.close();
  const db=new Store(h.dir);
  const reconnected=new AccountService(db,h.vault);
  const requests=[];
  globalThis.fetch=async(url,opts)=>{requests.push({url,auth:opts.headers.Authorization,method:opts.method});return {status:200,ok:true,json:async()=>({accountId:'user-11',displayName:'QA Tester'}),headers:{get:()=>null}}};
  const user=await reconnected.test(a.id);
  assert.equal(user.accountId,'user-11');
  await (await reconnected.clientFor(db.getProfile(p.id))).testAccountIdentity(db.getProfile(p.id));
  assert.equal(requests.length,2);
  assert.ok(requests.every(r=>r.method==='GET'&&r.url==='https://team.atlassian.net/rest/api/3/myself'));
  assert.equal(Buffer.from(requests[0].auth.slice(6),'base64').toString(),'tester@example.com:MOCK_TOKEN_ONLY');
  assert.ok(!readFileSync(db.dbFile).toString('utf8').includes('MOCK_TOKEN_ONLY'));
  db.close();
 } finally {globalThis.fetch=originalFetch;rmSync(h.dir,{recursive:true,force:true})}
});

test('G3-C9 account test reports actionable 401 and 403 without mutating Jira',async()=>{
 const h=harness();const original=globalThis.fetch;const calls=[];
 try {
  const a=await h.svc.create(input());
  let status=401;
  globalThis.fetch=async(url,opts)=>{calls.push({url,method:opts.method});return {status,ok:false,json:async()=>({errorMessages:[],errors:{}}),headers:{get:()=>null}}};
  for(status of [401,403]){
   await assert.rejects(()=>h.svc.test(a.id),status===401?/인증 실패\(401\).*다시 등록/:/권한 없음\(403\).*권한 범위/);
  }
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.method==='GET'&&c.url.endsWith('/rest/api/3/myself')));
 }finally{globalThis.fetch=original;h.clean()}
});

test('G3-C9 account test rejects malformed identity and does not imply verified credentials',async()=>{
 const h=harness();const original=globalThis.fetch;
 try {
  const a=await h.svc.create(input());
  globalThis.fetch=async()=>({status:200,ok:true,json:async()=>({displayName:'User'}),headers:{get:()=>null}});
  await assert.rejects(()=>h.svc.test(a.id),/사용자 ID를 확인하지 못/);
 }finally{globalThis.fetch=original;h.clean()}
});

test('G3-C9 account UI displays inline saving, connection success and failure with aria status',()=>{
 const script=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 for(const term of ['계정 저장 실패','계정 저장 완료','연결 실패 ·','연결 성공 ·','연결 확인 중','setAccountFeedback'])assert.ok(script.includes(term),term);
 assert.match(html,/id="account-feedback" role="status" aria-live="polite"/);
 assert.match(html,/id="a-test"[^>]*>연결 다시 확인/);
});
