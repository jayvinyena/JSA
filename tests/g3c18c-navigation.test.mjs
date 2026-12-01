/** BUILD_MARKER: JSA_LOCAL_G3C18C_V1_5_60_20261117 | sticky navigation / NO Jira Production Write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=(f)=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('public/index.html'),css=read('public/app.css'),js=read('public/app.js'),server=read('src/server.mts');

test('one top-level tablist with exclusive drafts/templates and persistent new-rule entry',()=>{
 for(const id of ['ux-pane-drafts','ux-pane-templates','ux-tab-drafts','ux-tab-templates','automation-nav-project'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/role="tablist" aria-label="규칙 라이브러리 기능"/);
 assert.match(html,/id="ux-pane-templates"[^>]*hidden/);
 assert.match(html,/data-library-view="drafts"/);assert.match(html,/data-library-view="templates"/);
 assert.equal((html.match(/data-ux-new-rule="composer"/g)||[]).length,1);
 assert.match(css,/\.ux-navigation-bar\{[^}]*position:sticky;top:0;/);
 assert.match(css,/\.ux-nav-pane\[hidden\]/);
 const a=html.slice(html.indexOf('id="automation-library-screen"'),html.indexOf('id="automation-editor-screen"'));
 assert.ok(a.indexOf('id="ux-pane-drafts"')<a.indexOf('id="ux-pane-templates"'));
 assert.ok(a.indexOf('id="automation-draft-list"')<a.indexOf('id="automation-template-list"'));
});
test('basic 4 and user templates are in one filtered pane without duplicates',()=>{
 assert.equal((html.match(/data-ux-template=/g)||[]).length,4);
 assert.match(html,/data-template-filter="ALL"/);
 assert.match(html,/data-template-filter="BUILTIN"/);
 assert.match(html,/data-template-filter="CUSTOM"/);
 assert.match(js,/basic\.hidden=next==='CUSTOM'/);
 assert.match(js,/custom\.hidden=next==='BUILTIN'/);
 assert.match(js,/setLibraryView\('templates',\{resetScroll:true\}\);setTemplateFilter\('CUSTOM'\)/);
});
test('tab change uses only local visibility and focus, never POST or activation',()=>{
 const nav=js.slice(js.indexOf('function setTemplateFilter(next)'),js.indexOf('/* G3-C17-B:'));
 assert.match(nav,/aria-selected/);assert.match(nav,/tabIndex=active\?0:-1/);
 assert.match(nav,/ArrowLeft/);assert.match(nav,/ArrowRight/);assert.match(nav,/Home/);assert.match(nav,/End/);
 assert.doesNotMatch(nav,/\bapi\(/);
 assert.doesNotMatch(nav,/\/api\/production/);
 assert.match(js,/showAutomationScreen\('library'\)/);
 assert.match(js,/function confirmLeaveAutomationEditor/);
});
test('project changes clear old draft/template state; late responses cannot render',()=>{
 const switcher=js.slice(js.indexOf('function changeActiveProfile(id)'),js.indexOf('function renderSidebar()',js.indexOf('function changeActiveProfile(id)')));
 assert.match(switcher,/state\.ruleTemplates=\[\];state\.ruleDrafts=\[\];state\.composerDrafts=\[\]/);
 assert.match(switcher,/state\.libraryView='drafts';state\.templateFilter='ALL'/);
 assert.match(js,/const data=await api\('\/api\/rule-drafts\?profileId='/);
 assert.match(js,/const data=await api\('\/api\/composed-rules\?profileId='/);
 assert.ok(js.match(/if\(current\(\)\?\.id!==p\.id\)return/g).length>=5);
});
test('draft/edit IDs, template storage and Jira write guard remain untouched',()=>{
 for(const id of ['automation-template-create','automation-template-list','automation-draft-list','composer-validate','composer-export-csv'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
// Pure DOM state-change checks, no network or real persistence.
test('tab state preserves data and selected tab with accessible one-click switching',()=>{
 const body=js.slice(js.indexOf('function updateLibraryNavigationCounts(){'),js.indexOf("for(const btn of document.querySelectorAll('[data-library-view]')){\n btn.addEventListener"));
 const elems={
  'ux-nav-draft-total':{textContent:''},'ux-nav-template-total':{textContent:''},
  'automation-nav-project':{textContent:''},'ux-pane-drafts':{hidden:false},'ux-pane-templates':{hidden:true},
  'ux-tab-drafts':{focus(){this.focused=true;}},'ux-tab-templates':{focus(){this.focused=true;}}
 };
 const buttons=['drafts','templates'].map(view=>({dataset:{libraryView:view},classList:{toggle(name,v){this[name]=v}},setAttribute(k,v){this[k]=v},tabIndex:0}));
 const basic={hidden:false},custom={hidden:false};
 const filters=['ALL','BUILTIN','CUSTOM'].map(templateFilter=>({dataset:{templateFilter},classList:{toggle(){}},setAttribute(){}}));
 const ctx={state:{ruleDrafts:[{}],composerDrafts:[{},{}],ruleTemplates:[{}],libraryView:'drafts',templateFilter:'ALL'},
  current:()=>({name:'프로젝트',projectKey:'DEMO'}),$:(id)=>elems[id],
  document:{querySelector(s){return s==='.ux-library-quickstart'?basic:custom},querySelectorAll(s){return s==='[data-library-view]'?buttons:filters}},
  window:{scrollTo(){}},};
 vm.runInNewContext(body+';this.setLibraryView=setLibraryView;this.setTemplateFilter=setTemplateFilter;this.updateLibraryNavigationCounts=updateLibraryNavigationCounts;',ctx);
 ctx.setLibraryView('templates');
 assert.equal(ctx.state.libraryView,'templates');assert.equal(elems['ux-pane-drafts'].hidden,true);
 assert.equal(elems['ux-pane-templates'].hidden,false);assert.equal(buttons[1]['aria-selected'],'true');
 assert.equal(elems['ux-nav-draft-total'].textContent,'3');assert.equal(elems['ux-nav-template-total'].textContent,'5');
 ctx.setTemplateFilter('CUSTOM');assert.equal(basic.hidden,true);assert.equal(custom.hidden,false);
 ctx.setLibraryView('drafts',{focus:true});assert.equal(elems['ux-pane-templates'].hidden,true);
 assert.ok(elems['ux-tab-drafts'].focused);
 assert.equal(ctx.state.ruleDrafts.length,1);assert.equal(ctx.state.ruleTemplates.length,1);
});
