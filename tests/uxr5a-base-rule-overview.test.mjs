/** UX-R5-A: canonical six-rule list, per-project Dry Run state, condition lookup safety. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html');
const app=read('public/app.js');
const domain=read('src/domain.mts');
const server=read('src/server.mts');
const catalog=read('src/rule-catalog.mts');
function element(tag,cls,value){return {
 tag,cls,textContent:String(value??''),dataset:{},children:[],attrs:{},
 append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=[...nodes]},
 setAttribute(name,value){this.attrs[name]=value}
};}
const code=app.slice(app.indexOf('function renderBaseRuleOverview(){'),app.indexOf('function renderUnifiedDraftList(){'));
function fixture(){
 const elements={'uxr5-base-list':element('div'),'uxr5-base-context':element('p'),'uxr5-base-total':element('span')};
 const context={p:{id:'p1',name:'DEMO',projectKey:'DEMO',enabledRules:['RULE-005']},
  state:{baseRuleConditionsStatus:'ready',ruleDrafts:[{id:'new',actionRuleId:'RULE-005',profileId:'p1',conditions:[{field:'status'}]},{id:'old',actionRuleId:'RULE-005',profileId:'p1',conditions:[]}],rules:[
   {id:'RULE-005',name:'상위 종료일 동기화',defaultEnabled:false,description:'상위 기한을 하위 최대값으로 조정'},
   {id:'RULE-001',name:'상위 상태 동기화',defaultEnabled:true,description:'상위 상태 조정'}]},
  $:id=>elements[id],current:()=>context.p,el:element};
 vm.runInNewContext(code+';this.render=renderBaseRuleOverview;',context);
 return {context,elements,render:()=>context.render()};
}
test('R5A canonical base-rule area is always before optional draft list, with no additional API or form',()=>{
 assert.ok(html.indexOf('id="uxr5-base-list"')<html.indexOf('id="automation-draft-list"'));
 for(const id of ['uxr5-base-list','uxr5-base-context','uxr5-open-rule-settings','automation-draft-list'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/규칙 전체/);
 assert.match(app,/state\.rules=\(await api\('\/api\/rules'\)\)\.rules/);
 assert.match(app,/Array\.isArray\(p\.enabledRules\)/);
 assert.match(app,/renderBaseRuleOverview\(\);/);
 assert.doesNotMatch(code,/\bapi\s*\(|\bfetch\s*\(|\bPOST\b|\bPUT\b|\bDELETE\b|localStorage/);
 assert.match(html,/id="uxr5b-pending"/);
});
test('R5A saved project switch ON/OFF supersedes catalog defaultEnabled and uses latest condition',()=>{
 const {context,elements,render}=fixture();render();
 const rows=elements['uxr5-base-list'].children;
 assert.equal(rows.length,2);
 const badge0=rows[0].children[1].children[0],condition0=rows[0].children[1].children[1];
 assert.equal(badge0.textContent,'Dry Run 대상 ON');assert.equal(condition0.textContent,'최신 저장 조건 · 1개');
 assert.equal(rows[1].children[1].children[0].textContent,'Dry Run 대상 OFF');
 context.p={id:'p2',name:'DEMO',projectKey:'DEMO',enabledRules:['RULE-001']};
 context.state.ruleDrafts=[];context.state.baseRuleConditionsStatus='ready';render();
 assert.equal(elements['uxr5-base-list'].children[0].children[1].children[0].textContent,'Dry Run 대상 OFF');
 assert.equal(elements['uxr5-base-list'].children[1].children[1].children[0].textContent,'Dry Run 대상 ON');
 assert.equal(elements['uxr5-base-list'].children[1].children[1].children[1].textContent,'기본 조건 사용');
});
test('R5A project not selected and failed condition lookup do not claim saved default',()=>{
 const {context,elements,render}=fixture();
 context.p=null;render();
 assert.equal(elements['uxr5-base-list'].children[0].children[1].children[0].textContent,'프로젝트 상태 미확인');
 context.p={id:'p1',name:'DEMO',projectKey:'DEMO',enabledRules:['RULE-001']};
 context.state.baseRuleConditionsStatus='error';render();
 assert.equal(elements['uxr5-base-list'].children[1].children[1].children[1].textContent,'조건 확인 불가');
 context.state.baseRuleConditionsStatus='loading';render();
 assert.equal(elements['uxr5-base-list'].children[1].children[1].children[1].textContent,'조건 조회 중');
});
test('R5A six built-in rules, unchanged server guard, and local-only settings action',()=>{
 for(const id of ['RULE-001','RULE-002','RULE-003','RULE-004','RULE-005','RULE-006'])assert.ok(catalog.includes(id));
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(app,/\$\('uxr5-open-rule-settings'\)\.addEventListener\('click',\(\)=>selectTab\('config'\)\)/);
});
