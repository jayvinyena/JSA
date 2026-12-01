/** UX-R5-C: rules are distinct from optional condition history and never cause Jira writes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const read=(p)=>readFileSync(new URL(p,root),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),server=read('src/server.mts');
const slice=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));
function el(tag,cls,content){const o={tag,cls,textContent:String(content??''),children:[],attrs:{},events:{},dataset:{},append(...items){this.children.push(...items)},replaceChildren(...items){this.children=[...items]},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.events[k]=f}};return o;}
function setup(status='ready'){
 const elements={
  'uxr5c-custom-list':el('div'), 'uxr5c-custom-count':el('span'), 'uxr5c-custom-query':{value:''},
  'uxr5c-history':{open:false,scrollIntoView(){}},'automation-draft-query':{value:'',focus(){}},'automation-draft-type':{value:'ALL'},'automation-draft-usage':{value:'BASE_PREVIOUS'},'automation-draft-sort':{value:'NAME'}
 };
 const context={state:{composerDraftsStatus:status,composerDrafts:[{id:'one',name:'검증 작업',profileId:'p1',conditions:[],actions:[],updatedAt:'2026-11-20T00:00:00Z'}],rules:[{id:'RULE-001'}],baseRuleConditionsStatus:'ready'},p:{id:'p1'},current:()=>context.p,$:id=>elements[id],el,format:()=> '2026-11-20',openExistingDraft:()=>{},openDuplicatedDraft:()=>{},openTemplateCreate:()=>{},deleteLibraryDraft:()=>{},renderUnifiedDraftList:()=>{context.rerender=true;}};
 vm.createContext(context);
 vm.runInContext(slice('function renderUxr5cCustomRules(){','function renderUnifiedDraftList(){')+';this.render=renderUxr5cCustomRules;this.openHistory=openUxr5cRuleHistory;',context);
 return {context,elements};
}
test('UX-R5-C places base RULEs, user drafts and collapsible condition archive in that order',()=>{
 const ids=['uxr5-base-list','uxr5c-custom-list','uxr5c-history','automation-draft-list','ux-pane-templates'];
 for(const id of ids)assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);
 for(let i=1;i<ids.length;i++)assert.ok(html.indexOf(`id="${ids[i-1]}"`)<html.indexOf(`id="${ids[i]}"`));
 assert.match(html,/<details id="uxr5c-history"/);
 assert.match(html,/<option value="conditions" selected>/);
 assert.match(html,/사용자 정의 규칙/);
});
test('custom rule list is project-scoped and never mislabels unlinked drafts as active',()=>{
 const {context,elements}=setup();context.render();
 assert.equal(elements['uxr5c-custom-count'].textContent,'1개');
 const rows=elements['uxr5c-custom-list'].children;
 assert.equal(rows.length,1);assert.equal(rows[0].children[1].textContent,'저장된 초안 · 자동 실행 미연결');
 assert.equal(rows[0].children[2].children.length,4);
 elements['uxr5c-custom-query'].value='일치하지않음';context.render();
 assert.equal(elements['uxr5c-custom-list'].children.length,1);
 assert.equal(elements['uxr5c-custom-count'].textContent,'0 / 1개');
 context.p={id:'p2'};elements['uxr5c-custom-query'].value='';context.render();
 assert.equal(elements['uxr5c-custom-count'].textContent,'0개');
});
test('unknown or failed custom draft query is not reported as zero',()=>{
 const {context,elements}=setup('error');context.render();
 assert.equal(elements['uxr5c-custom-count'].textContent,'확인 불가');
 assert.match(elements['uxr5c-custom-list'].children[0].textContent,/0건으로 표시하지 않습니다/);
 context.state.composerDraftsStatus='loading';context.render();
 assert.equal(elements['uxr5c-custom-count'].textContent,'조회 중');
});
test('base RULE history shortcut opens the existing read-only history without server writes',()=>{
 const {context,elements}=setup();context.openHistory('RULE-001');
 assert.equal(elements['uxr5c-history'].open,true);
 assert.equal(elements['automation-draft-query'].value,'RULE-001');
 assert.equal(elements['automation-draft-type'].value,'conditions');
 assert.equal(elements['automation-draft-usage'].value,'ALL');
 assert.equal(context.rerender,true);
 const changes=slice('function renderUxr5cCustomRules(){','function renderUnifiedDraftList(){');
 assert.doesNotMatch(changes,/\bapi\s*\(|\bfetch\s*\(|localStorage|sessionStorage|\bPOST\b|\/api\/production/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
