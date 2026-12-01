/** BUILD_MARKER: JSA_LOCAL_G3C8_V1_5_9_20261106 | Accounts / metadata / isolation / lifecycle */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from '../dist/store.mjs';
import {AccountService} from '../dist/account-service.mjs';
import {validateAccountInput,jiraApiRoot} from '../dist/account.mjs';
import {validateProfile,defaultProfileInput} from '../dist/domain.mjs';
class MemoryVault {
  secrets=new Map();writes=0;deletes=0;
  has(id){return this.secrets.has(id)}
  async save(id,token){this.secrets.set(id,token);this.writes++}
  async load(id){if(!this.secrets.has(id))throw new Error('missing secret');return this.secrets.get(id)}
  async remove(id){this.secrets.delete(id);this.deletes++}
}
const site='https://team.atlassian.net';
const input=(more={})=>({name:'팀 계정',siteUrl:site,email:'user@example.com',authMode:'classic',cloudId:'',token:'G3C8_ONLY_DUMMY_TOKEN_NEVER_REAL',...more});
function dbHarness(){const dir=mkdtempSync(join(tmpdir(),'jsa-g3c8-')),db=new Store(dir),vault=new MemoryVault(),svc=new AccountService(db,vault);return {dir,db,vault,svc,clean(){db.close();rmSync(dir,{recursive:true,force:true})}}}
function profile(account,siteUrl=site){return {...defaultProfileInput(),...validateProfile({...defaultProfileInput(),name:'P',projectKey:'DEMO',jiraBaseUrl:siteUrl,accountId:account?.id||'',sourceMode:'JIRA'})};}

test('G3-C8 strict site / email / scope ID validation',()=>{
 assert.equal(validateAccountInput(input({siteUrl:'https://TEAM.atlassian.net/'})).siteUrl,site);
 for(const bad of ['http://team.atlassian.net','https://team.atlassian.net@evil.test','https://evil.test','https://team.atlassian.net/x'])assert.throws(()=>validateAccountInput(input({siteUrl:bad})));
 assert.throws(()=>validateAccountInput(input({email:'invalid@'})));
 assert.throws(()=>validateAccountInput(input({token:''})));
 assert.throws(()=>validateAccountInput(input({token:'line\nbreak'})));
 assert.throws(()=>validateAccountInput(input({authMode:'scoped',cloudId:''})),/Cloud ID/);
 const uuid='c0ffee00-1234-5678-9abc-000000000011';
 assert.equal(jiraApiRoot(validateAccountInput(input({authMode:'scoped',cloudId:uuid}))),`https://api.atlassian.com/ex/jira/${uuid}`);
});

test('G3-C8 account CRUD persists only metadata; token is never exposed in public JSON or SQLite',async()=>{
 const h=dbHarness();try{
  const acc=await h.svc.create(input());assert.equal(acc.hasToken,true);assert.equal(acc.email,'user@example.com');assert.ok(!('token' in acc));assert.ok(!('credentialRef' in acc));
  const raw=JSON.stringify(h.svc.list());assert.doesNotMatch(raw,/G3C8_ONLY_DUMMY_TOKEN_NEVER_REAL/);assert.doesNotMatch(raw,/credentialRef/);
  const dbBytes=readFileSync(h.db.dbFile).toString('utf8');assert.ok(!dbBytes.includes('G3C8_ONLY_DUMMY_TOKEN_NEVER_REAL'));
  const oldRef=h.db.getAccount(acc.id).credentialRef;
  const renamed=await h.svc.update(acc.id,input({name:'변경된 이름',token:''}));assert.equal(renamed.name,'변경된 이름');assert.equal(h.db.getAccount(acc.id).credentialRef,oldRef);assert.equal(h.vault.writes,1);
  await assert.rejects(()=>h.svc.update(acc.id,input({email:'other@example.com',token:''})),/토큰/);
  await h.svc.update(acc.id,input({email:'other@example.com',token:'SECOND_DUMMY_TOKEN'}));assert.ok(!h.vault.has(oldRef));assert.equal(h.vault.writes,2);
  const p=h.db.createProfile(profile(h.db.getAccount(acc.id)));
  assert.equal(h.db.countAccountReferences(acc.id),1);await assert.rejects(()=>h.svc.delete(acc.id),/프로젝트/);
  h.db.updateProfile(p.id,profile(null));assert.equal(h.db.countAccountReferences(acc.id),0);
  assert.deepEqual(await h.svc.delete(acc.id),{deleted:true});assert.equal(h.svc.list().length,0);assert.equal(h.vault.secrets.size,0);
 }finally{h.clean()}
});

test('G3-C8 multiple accounts are isolated by project site and auth selection; cached token rotation refreshes client',async()=>{
 const h=dbHarness();const original=globalThis.fetch;const calls=[];
 try{
  const classic=await h.svc.create(input({token:'SECRET_A'}));
  const scoped=await h.svc.create(input({name:'Scoped',siteUrl:'https://other.atlassian.net',email:'service@example.com',authMode:'scoped',cloudId:'12345678-1234-1234-1234-123456789abc',token:'SECRET_B'}));
  const p1=profile(classic),p2=profile(scoped,'https://other.atlassian.net');
  assert.equal(h.svc.hasCredential(p1),true);assert.equal(h.svc.hasCredential(p2),true);
  assert.throws(()=>h.svc.assertProfileBinding(profile(classic,'https://other.atlassian.net')),/사이트/);
  globalThis.fetch=async(url,options)=>{calls.push({url,header:options.headers.Authorization,redirect:options.redirect});return {ok:true,json:async()=>({displayName:'unit',accountId:'account-1'}),status:200};};
  const a=await h.svc.clientFor(p1),b=await h.svc.clientFor(p2);
  await a.testAccountIdentity(p1);await b.testAccountIdentity(p2);
  assert.equal(calls[0].url,'https://team.atlassian.net/rest/api/3/myself');
  assert.equal(calls[1].url,'https://api.atlassian.com/ex/jira/12345678-1234-1234-1234-123456789abc/rest/api/3/myself');
  assert.equal(Buffer.from(calls[0].header.slice(6),'base64').toString(),'user@example.com:SECRET_A');
  assert.equal(Buffer.from(calls[1].header.slice(6),'base64').toString(),'service@example.com:SECRET_B');
  assert.ok(calls.every(x=>x.redirect==='error'));
  const first=a;
  await h.svc.update(classic.id,input({token:'SECRET_C'}));
  assert.notEqual(await h.svc.clientFor(p1),first);
  assert.equal(await h.svc.clientFor(p1),await h.svc.clientFor(p1));
  h.vault.secrets.clear();assert.equal(h.svc.hasCredential(p1),false);await assert.rejects(()=>h.svc.clientFor(p1),/토큰 파일/);
 }finally{globalThis.fetch=original;h.clean()}
});

test('G3-C8 old profile without account assignment does not auto-select an unrelated saved account',async()=>{
 const h=dbHarness();try{await h.svc.create(input());await assert.rejects(()=>h.svc.clientFor(profile(null)),/계정이 설정되지/);}finally{h.clean()}
});

test('G3-C8 account registration failure does not persist orphan DPAPI reference',async()=>{
 const h=dbHarness();try{const original=h.db.createAccount.bind(h.db);h.db.createAccount=()=>{throw new Error('simulate SQL failure')};
 await assert.rejects(()=>h.svc.create(input()),/simulate SQL failure/);assert.equal(h.vault.secrets.size,0);h.db.createAccount=original;
 }finally{h.clean()}
});
