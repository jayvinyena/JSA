/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | draft edit/copy/delete UX and read-only guard */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const js=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const slice=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end,js.indexOf(start)));
const draft={id:'00000000-0000-0000-0000-000000000001',profileId:'demo',name:'기존 규칙',actionRuleId:'RULE-001',conditions:[],actions:[{type:'ADD_LABEL',value:'review'}]};
test('library exposes explicitly named edit/copy/delete rather than an ambiguous row click',()=>{
 const body=slice('function renderUnifiedDraftList(){',"$('automation-draft-query').addEventListener");
 assert.match(body,/automation-draft-edit','수정'/);
 assert.match(body,/automation-draft-clone','복제'/);
 assert.match(body,/automation-draft-delete','삭제'/);
 assert.match(body,/openExistingDraft\(mode,d\)/);
 assert.match(body,/openDuplicatedDraft\(mode,d\)/);
 assert.match(body,/deleteLibraryDraft\(mode,d,remove\)/);
 assert.doesNotMatch(body,/item\.addEventListener\('click'/);
 assert.match(html,/id="automation-editor-edit-hint"/);
 assert.match(css,/ux-editor-mode-notice\[data-mode="copy"\]/);
});
test('edit loads same saved id; clone remains new unsaved draft',()=>{
 const ctx={current:()=>({id:'demo'}),state:{editorOrigin:'new'},switchAutomationMode:()=>{},setComposerDraft:d=>{ctx.loaded=d;},setDraft:d=>{ctx.loaded=d;},openAutomationEditor:()=>{},notify:()=>{}};
 vm.runInNewContext(slice('function openExistingDraft(', 'async function deleteLibraryDraft(')+';this.openExistingDraft=openExistingDraft',ctx);
 ctx.openExistingDraft('composer',draft);
 assert.equal(ctx.loaded.id,draft.id);assert.equal(ctx.state.editorOrigin,'edit');
 assert.match(js,/state\.editorOrigin='copy'/);
 assert.match(js,/setComposerDraft\(\{\.\.\.copy,id:null\}\)/);
 assert.match(js,/id\?'\/api\/composed-rules\/'\+id:'\/api\/composed-rules'/);
});
test('delete cancelled does not send request; confirmed delete uses existing local-only endpoint',async()=>{
 let calls=[];let confirmed=false;let refreshed=0;
 const context={current:()=>({id:'demo'}),state:{editingRuleId:null},confirm:()=>confirmed,
  busyRun:async(b,work)=>await work(),api:async(path,method)=>{calls.push({path,method});return {deleted:true};},
  resetDraft:()=>{},resetComposer:()=>{},loadAutomationDrafts:async()=>{refreshed++},notify:()=>{}};
 vm.runInNewContext(slice('async function deleteLibraryDraft(','function renderUnifiedDraftList(){')+';this.deleteLibraryDraft=deleteLibraryDraft',context);
 await context.deleteLibraryDraft('conditions',draft,{});assert.equal(calls.length,0);assert.equal(refreshed,0);
 confirmed=true;
 await context.deleteLibraryDraft('conditions',draft,{});
 assert.equal(calls.length,1);assert.equal(calls[0].path,'/api/rule-drafts/'+draft.id);assert.equal(calls[0].method,'DELETE');assert.equal(refreshed,1);
 assert.match(js,/이전(?:에 저장된)? 조건 또는 기본 조건/);
 assert.doesNotMatch(slice('async function deleteLibraryDraft(','function renderUnifiedDraftList(){'),/\/api\/production\/execute/);
});
test('editor shows unmistakable mode-specific title and saving target',()=>{
 const s=slice('function updateAutomationEditorHeading(){','function openAutomationEditor(');
 for(const x of ['기존 초안 수정','복제본으로 새 초안 작성','새 초안 작성','기존 룰 초안 변경사항 저장','새 룰 초안 저장'])assert.ok(s.includes(x),x);
 assert.match(s,/editing\?'edit':state\.editorOrigin==='copy'\?'copy':state\.editorOrigin==='template'\?'template':'new'/);
 assert.ok(s.includes("$('rule-save').textContent=state.editingRuleId"));
 assert.ok(s.includes("$('composer-save').textContent=state.editingComposerId"));
});
