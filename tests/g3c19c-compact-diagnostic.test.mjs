/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | compact readonly diagnosis acceptance */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/app.js'),css=read('public/app.css'),html=read('public/index.html');
const start=js.indexOf('function recommendOperationRecovery('),end=js.indexOf('function renderOperationAcceptanceSnapshot(');
assert.ok(start>=0&&end>start);
const source=js.slice(start,end);
function node(tag='div',name='',value=''){
 return {tag,cls:name,textContent:value,children:[],dataset:{},attrs:{},hidden:false,handlers:{},
  append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=[...nodes]},
  setAttribute(key,value){this.attrs[key]=value},addEventListener(key,handler){this.handlers[key]=handler}};
}
function make(){
 const ids=['ops-recovery-list','ops-recovery-status','ops-recovery-footer','ops-recovery-count','ops-recovery-toggle'];
 const elements=Object.fromEntries(ids.map(id=>[id,node()]));
 const state={selectedId:'P1',operationsRecoveryExpanded:false,operationsRecoveryActions:null};
 const ctx={state,$:id=>elements[id],el:node};
 vm.runInNewContext(source+';this.recommend=recommendOperationRecovery;this.render=renderOperationRecovery;',ctx);
 return {state,elements,render:ctx.render,recommend:ctx.recommend};
}
function sample(){
 return [
  {settings:{enabled:false,slackEnabled:true},status:{lastStatus:'ERROR',lastMessage:'TOP_SECRET',lastRunId:'SECRET_RUN'},lastSlack:'SECRET_WEBHOOK 전송 실패',slackConfigured:true,running:false},
  {runs:[{profileId:'P1',status:'ERROR',lastError:'SENSITIVE_ISSUE',projectKey:'SECRET_PROJECT'},{profileId:'P1',status:'PAUSED'},{profileId:'P2',status:'ERROR'}]}
 ];
}
test('C1 compact details are clearly read-only and support accessible expansion',()=>{
 assert.match(html,/<summary>진단 상세 열기/);
 assert.match(html,/id="ops-recovery-toggle" aria-expanded="false" aria-controls="ops-recovery-list"/);
 assert.match(html,/id="ops-recovery-count" aria-live="polite"/);
 assert.match(css,/\.ops-recovery-footer\[hidden\]\{display:none!important\}/);
});
test('C2 displays only top 3 items, preserves all-item priority count and action order',()=>{
 const {render,state,elements}=make();const [d,r]=sample();
 render(d,r);
 const list=elements['ops-recovery-list'];
 assert.equal(list.children.length,3);
 assert.equal(elements['ops-recovery-status'].textContent,'우선 확인 4건');
 assert.equal(elements['ops-recovery-footer'].hidden,false);
 assert.equal(elements['ops-recovery-count'].textContent,'전체 5건 중 3건 표시');
 assert.equal(elements['ops-recovery-toggle'].attrs['aria-expanded'],'false');
 assert.equal(elements['ops-recovery-toggle'].textContent,'나머지 2건 보기');
 assert.ok(list.children.every(c=>c.dataset.tone==='error'));
 assert.equal(state.operationsRecoveryActions.length,5);
});
test('C3 opening and collapsing uses redacted cached actions, not a network request',()=>{
 const {render,state,elements}=make();const [d,r]=sample();
 render(d,r);
 state.operationsRecoveryExpanded=true;render();
 assert.equal(elements['ops-recovery-list'].children.length,5);
 assert.equal(elements['ops-recovery-count'].textContent,'전체 5건 중 5건 표시');
 assert.equal(elements['ops-recovery-toggle'].attrs['aria-expanded'],'true');
 assert.equal(elements['ops-recovery-toggle'].textContent,'접기');
 state.operationsRecoveryExpanded=false;render();
 assert.equal(elements['ops-recovery-list'].children.length,3);
 const safe=JSON.stringify(state.operationsRecoveryActions);
 for(const raw of ['TOP_SECRET','SECRET_WEBHOOK','SECRET_RUN','SENSITIVE_ISSUE','SECRET_PROJECT']) assert.equal(safe.includes(raw),false,raw);
 assert.doesNotMatch(source,/\bapi\s*\(|\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bPOST\b|\bPUT\b|\bDELETE\b/);
});
test('C4 all clear and API failure states are not accidentally hidden or shown as zero',()=>{
 const {render,elements}=make();
 render(null,null);
 assert.equal(elements['ops-recovery-status'].textContent,'우선 확인 1건');
 assert.equal(elements['ops-recovery-list'].children.length,1);
 assert.equal(elements['ops-recovery-footer'].hidden,true);
 const {render:render2,elements:elements2}=make();
 render2({settings:{enabled:true,slackEnabled:false},status:{lastStatus:'SUCCESS'},lastSlack:'전송 성공',slackConfigured:false}, {runs:[{profileId:'P1',status:'SUCCESS'}]});
 assert.equal(elements2['ops-recovery-status'].textContent,'추가 확인 없음');
 assert.equal(elements2['ops-recovery-list'].children.length,1);
 assert.equal(elements2['ops-recovery-footer'].hidden,true);
});
test('C5 project switch resets expansion and no raw GET response is retained',()=>{
 assert.match(js,/state\.operationsRecoveryExpanded=false;state\.operationsRecoveryActions=null;const g=/);
 assert.match(js,/state\.operationsRecoveryActions=null;\n \$\('ops-recovery-footer'\)\.hidden=true;/);
 assert.match(js,/renderOperationRecovery\(\);/);
 assert.doesNotMatch(js,/lastOperationSettings|lastOperationRuns/);
 assert.match(css,/\.ops-recovery-footer \.button\{[^}]*width:166px;min-width:166px;max-width:166px;[^}]*height:36px/);
});
