/** BUILD_MARKER: JSA_LOCAL_G3C18B_V1_5_59_20261117 | local templates / NO Jira write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
import {spawn} from 'node:child_process';

const uid='11111111-2222-4333-8444-555555555555';
const baseRule={profileId:DEMO_ID,name:'기본 룰 테스트',trigger:'MANUAL',match:'ALL',actionRuleId:'RULE-001',conditions:[{field:'status',operator:'is',value:'완료'}]};
const customRule={profileId:DEMO_ID,name:'상태별 라벨',trigger:'MANUAL',match:'ALL',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'}]};
function withStore(callback){const dir=mkdtempSync(join(tmpdir(),'jsa18b-'));const store=new Store(dir);try{return callback(store,dir);}finally{store.close();rmSync(dir,{recursive:true,force:true});}}

test('local user templates freeze both draft kinds without changing latest base-rule selection',()=>withStore(store=>{
 const before=store.createRuleDraft(baseRule), composed=store.createComposedDraft(customRule);
 const filterBefore=store.getBaseRuleFilterSnapshot(DEMO_ID);
 const a=store.createRuleTemplate({profileId:DEMO_ID,sourceType:'conditions',sourceDraftId:before.id,name:'기본 룰 템플릿'});
 const b=store.createRuleTemplate({profileId:DEMO_ID,sourceType:'composer',sourceDraftId:composed.id,name:'나의 라벨 템플릿'});
 assert.deepEqual(store.getBaseRuleFilterSnapshot(DEMO_ID),filterBefore);
 assert.equal(store.listRuleDrafts(DEMO_ID).length,1);
 assert.equal(store.listComposedDrafts(DEMO_ID).length,1);
 assert.equal(store.listRuleTemplates(DEMO_ID).length,2);
 assert.equal(a.definition.actionRuleId,'RULE-001');
 assert.deepEqual(b.definition.actions,customRule.actions);
 assert.notEqual(a.id,b.id);
 assert.ok(!('id' in b.definition));
 assert.throws(()=>store.createRuleTemplate({profileId:DEMO_ID,sourceType:'composer',sourceDraftId:composed.id,name:'나의 라벨 템플릿'}),/같은 이름/);
 assert.throws(()=>store.createRuleTemplate({profileId:DEMO_ID,sourceType:'composer',sourceDraftId:before.id,name:'잘못된 유형'}),/현재 프로젝트/);
 assert.equal(store.deleteRuleTemplate(b.id,uid.replace('2222','9999')),false);
 assert.equal(store.listRuleTemplates(DEMO_ID).length,2);
 assert.equal(store.deleteComposedDraft(composed.id),true);
 assert.deepEqual(store.getRuleTemplate(b.id)?.definition.actions,customRule.actions,'source deletion must not delete template');
 assert.equal(store.deleteRuleTemplate(b.id,DEMO_ID),true);
 assert.equal(store.getRuleDraft(before.id)?.name,baseRule.name);
 assert.deepEqual(store.getBaseRuleFilterSnapshot(DEMO_ID),filterBefore);
}));

test('template records survive DB restart without adding any rule drafts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa18b-restart-'));
 try{
  let store=new Store(dir);
  const d=store.createComposedDraft(customRule);
  const t=store.createRuleTemplate({profileId:DEMO_ID,sourceType:'composer',sourceDraftId:d.id,name:'재시작 테스트'});
  store.close();store=new Store(dir);
  assert.equal(store.listRuleTemplates(DEMO_ID).length,1);
  assert.equal(store.getRuleTemplate(t.id).name,'재시작 테스트');
  assert.equal(store.listComposedDrafts(DEMO_ID).length,1);
  store.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('client provides explicit template status and does not reuse a previous draft id',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const script=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(html,/data-ux-template="done-label"/);
 assert.match(html,/data-ux-template="label-cleanup"/);
 assert.match(html,/data-ux-template="due-shift"/);
 assert.match(html,/data-ux-template="component-add"/);
 for(const id of ['automation-template-create','automation-template-list','automation-template-name','automation-template-count'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(script,/sourceDraftId:source\.draftId/);
 assert.match(script,/state\.editorOrigin='template'/);
 assert.match(script,/setComposerDraft\(\{\.\.\.input,id:null\}\)/);
 assert.match(script,/`템플릿으로 새 초안 작성`|'템플릿으로 새 초안 작성'/);
 const start=script.indexOf('function startFromRuleTemplate('),end=script.indexOf('async function deleteRuleTemplate(',start);
 assert.doesNotMatch(script.slice(start,end),/\bapi\(/);
});

test('local HTTP persists/reuses/deletes templates; Jira production write stays blocked',async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'jsa18b-http-'));
 const port=19865;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('../',import.meta.url).pathname,env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:tmp},stdio:['ignore','pipe','pipe']});
 let log='';child.stderr.on('data',d=>log+=String(d));child.stdout.on('data',d=>log+=String(d));
 const base=`http://127.0.0.1:${port}`;
 const call=async(path,method='GET',obj)=>{
  const response=await fetch(base+path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-JSA-Client':'local-ui'},body:method==='GET'?undefined:JSON.stringify(obj||{})});
  return {status:response.status,body:await response.json()};
 };
 try{
  let up=false;for(let i=0;i<50;i++){
   if(child.exitCode!==null)break;
   try{const r=await call('/api/health');if(r.status===200){up=true;break;}}catch{}
   await new Promise(resolve=>setTimeout(resolve,90));
  }
  assert.ok(up,'server did not start: '+log.slice(-900));
  const draft=await call('/api/composed-rules','POST',customRule);
  assert.equal(draft.status,201,JSON.stringify(draft.body));
  const make=await call('/api/rule-templates','POST',{profileId:DEMO_ID,sourceType:'composer',sourceDraftId:draft.body.draft.id,name:'운영 검토 템플릿'});
  assert.equal(make.status,201,JSON.stringify(make.body));
  assert.equal(make.body.productionWritesEnabled,false);
  const t=make.body.template;
  const list=await call('/api/rule-templates?profileId='+DEMO_ID);
  assert.equal(list.body.templates.length,1);
  assert.equal(list.body.templates[0].definition.actions[0].value,'review_done');
  const noSource=await call('/api/rule-templates','POST',{profileId:DEMO_ID,sourceType:'composer',sourceDraftId:uid,name:'없는 원본'});
  assert.equal(noSource.status,422);
  const writes=await call('/api/production/execute','POST',{});
  assert.equal(writes.status,403);
  const del=await call('/api/rule-templates/'+t.id,'DELETE',{profileId:DEMO_ID});
  assert.equal(del.status,200);
  const after=await call('/api/composed-rules?profileId='+DEMO_ID);
  assert.equal(after.body.drafts.length,1,'deleting a template must not delete the source rule');
 }finally{
  child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1800)});
  rmSync(tmp,{recursive:true,force:true});
 }
});
