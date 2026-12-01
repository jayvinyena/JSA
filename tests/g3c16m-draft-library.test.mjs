/** BUILD_MARKER: JSA_LOCAL_G3C16M_V1_5_51_20261116 | saved local drafts search/filter/clone, no production write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const fn=(name,next)=>js.slice(js.indexOf('function '+name+'('),js.indexOf(next,js.indexOf('function '+name+'(')));
const sample={id:'00000000-0000-0000-0000-000000000001',profileId:'p-demo',name:'M5 검토',trigger:'MANUAL',match:'ALL',updatedAt:'2026-11-16T05:00:00Z',conditions:[{field:'status',operator:'is',value:'진행 중'}],actions:[{type:'ADD_LABEL',value:'review'}]};
test('unified saved-draft controls are accessible without duplicate IDs',()=>{
 for(const id of ['automation-draft-list','automation-draft-query','automation-draft-type','automation-draft-reset','automation-draft-count']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 }
 assert.match(html,/value="conditions"/);
 assert.match(html,/value="composer"/);
 assert.match(html,/초안 검색/);
 assert.match(css,/\.automation-draft-toolbar/);
 assert.match(css,/@media\(max-width:530px\)/);
});
test('clone payload strips persistence identity and uses deep copies for both modes',()=>{
 const copy=vm.runInNewContext('('+fn('cloneDraftPayload','function openDuplicatedDraft')+')');
 const clone=copy('composer',sample);
 assert.equal(clone.name,'M5 검토 · 복사본');
 assert.equal(clone.profileId,sample.profileId);
 assert.ok(!('id' in clone)&&!('updatedAt' in clone)&&!('status' in clone));
 assert.deepEqual(JSON.parse(JSON.stringify(clone.actions)),sample.actions);
 clone.actions[0].value='changed';clone.conditions[0].value='완료';
 assert.equal(sample.actions[0].value,'review');assert.equal(sample.conditions[0].value,'진행 중');
 const basic=copy('conditions',{...sample,actionRuleId:'RULE-002'});
 assert.equal(basic.actionRuleId,'RULE-002');assert.ok(!('actions' in basic));
 const long=copy('composer',{...sample,name:'한'.repeat(100)});assert.ok(Array.from(long.name).length<=100);
 assert.throws(()=>copy('invalid',sample),/지원하지 않는/);
});
test('clone is unsaved until explicit save, especially for latest basic-rule filter',()=>{
 const copied=vm.runInNewContext('('+fn('cloneDraftPayload','function openDuplicatedDraft')+')');
 const context={
  current:()=>({id:'p-demo'}),state:{composerSavedSignature:'old',automationMode:'composer'},
  cloneDraftPayload:copied,
  switchAutomationMode:(mode)=>{context.mode=mode;},openAutomationEditor:(mode)=>{context.mode=mode;context.screen='editor';},setDraft:(d)=>{context.ruleDraft=d;},
  setComposerDraft:(d)=>{context.composedDraft=d;},renderComposerFlow:()=>{},renderUnifiedDraftList:()=>{},
  document:{querySelector:()=>({scrollIntoView:()=>{}})},notify:(s,error)=>{context.message=s;context.error=error;}
 };
 vm.runInNewContext(fn('openDuplicatedDraft','function renderAutomationDraftEmpty')+'; this.openDuplicatedDraft=openDuplicatedDraft;',context);
 context.openDuplicatedDraft('composer',sample);
 assert.equal(context.composedDraft.id,null);assert.equal(context.state.composerSavedSignature,null);
 assert.match(context.message,/저장하세요/);
 context.openDuplicatedDraft('conditions',{...sample,actionRuleId:'RULE-001'});
 assert.equal(context.ruleDraft.id,null);assert.match(context.message,/저장 전에는/);
 assert.ok(!/\bapi\s*\(/.test(fn('openDuplicatedDraft','function renderAutomationDraftEmpty')));
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
});
test('search, mode filter and clone controls reuse the existing two independent draft APIs',()=>{
 const render=fn('renderUnifiedDraftList',"$('automation-draft-query').addEventListener");
 assert.match(render,/classifyLibraryDrafts\(state\.ruleDrafts,state\.composerDrafts\)/);
 assert.match(render,/automation-draft-query/);assert.match(render,/automation-draft-type/);
 assert.match(render,/!visible\.length/);assert.match(render,/복제/);
 assert.match(js,/copy\.addEventListener\('click',\(\)=>openDuplicatedDraft/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
