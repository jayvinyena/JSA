/** BUILD_MARKER: JSA_LOCAL_G3C17B_V1_5_53_20261117 | library/editor screen separation, no Jira production writes */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const between=(from,to)=>js.slice(js.indexOf(from),js.indexOf(to,js.indexOf(from)));
test('library and editor are exclusive with intact legacy inputs and 4 starters',()=>{
 for(const id of ['automation-library-screen','automation-editor-screen','automation-back-library','automation-editor-title','automation-editor-status','automation-draft-list','composer-template','rule-action','composer-save']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 }
 assert.match(html,/id="automation-editor-screen"[^>]*hidden/);
 assert.equal((html.match(/data-ux-template=/g)||[]).length,4);
 assert.match(css,/\.automation-screen\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.ux-starter-choices/);
 assert.match(js,/showAutomationScreen\('library'\)/);
 assert.match(js,/openAutomationEditor\('composer'\)/);
});
test('dirty guard only blocks unsaved edits, not clean saved drafts',()=>{
 const source=between('function isAutomationDirty(', 'function showAutomationScreen(');
 const form={name:'',trigger:'MANUAL',match:'ALL',conditions:[],actionRuleId:'RULE-001'};
 const comp={name:'',trigger:'MANUAL',match:'ALL',conditions:[],actions:[{type:'ADD_LABEL',value:''}]};
 const ctx={state:{automationMode:'conditions',ruleSchema:{},composerSchema:{},basicSavedSignature:null,composerSavedSignature:null},draftFromForm:()=>form,draftComposer:()=>comp,composerSignature:()=>JSON.stringify(comp),confirm:()=>false};
 vm.runInNewContext(source+'; this.isAutomationDirty=isAutomationDirty;this.confirmLeaveAutomationEditor=confirmLeaveAutomationEditor;',ctx);
 assert.equal(ctx.isAutomationDirty(),false);
 form.name='미저장 규칙';assert.equal(ctx.isAutomationDirty(),true);assert.equal(ctx.confirmLeaveAutomationEditor(),false);
 ctx.confirm=()=>true;assert.equal(ctx.confirmLeaveAutomationEditor(),true);
 ctx.state.basicSavedSignature=JSON.stringify(form);assert.equal(ctx.isAutomationDirty(),false);
 form.conditions.push({field:'status',operator:'is',value:'완료'});assert.equal(ctx.isAutomationDirty(),true);
 ctx.state.automationMode='composer';ctx.state.composerSavedSignature=JSON.stringify(comp);
 assert.equal(ctx.isAutomationDirty(),false);
 comp.actions[0].value='review';assert.equal(ctx.isAutomationDirty(),true);
});
test('screen routing, main tab, project switch, browser exit and template replacement use guards',()=>{
 assert.match(js,/function selectTab\(tab\)[\s\S]*?confirmLeaveAutomationEditor\(\)/);
 assert.match(js,/function changeActiveProfile\(id\)[\s\S]*?confirmLeaveAutomationEditor\(\)/);
 assert.match(js,/function showLauncher\(\)[\s\S]*?confirmLeaveAutomationEditor\(\)/);
 assert.match(js,/beforeunload[\s\S]*?isAutomationDirty\(\)/);
 assert.match(js,/composer-example'\)\.addEventListener\('click',\(\)=>\{if\(confirmLeaveAutomationEditor\(\)\)exampleComposer\(\)/);
 assert.match(js,/rule-save'[\s\S]*?basicSavedSignature=JSON\.stringify\(draftFromForm\(\)\)/);
 assert.match(js,/composer-save'[\s\S]*?composerSavedSignature=sig/);
 assert.match(js,/data-ux-template/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
});
