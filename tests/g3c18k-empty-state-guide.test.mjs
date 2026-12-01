/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | read-only empty and unknown operations states */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),domain=read('src/domain.mts'),server=read('src/server.mts');
const source=js.slice(js.indexOf('function renderOperationEmptyGuide(d,runResult)'),js.indexOf('function renderOperationOverview(d,runResult)'));
function setup(){
 const nodes={
  'ops-next-check':{hidden:true},
  'ops-next-check-list':{children:[],replaceChildren(){this.children=[];},append(node){this.children.push(node)}}
 };
 const state={selectedId:'P1',profiles:[{id:'P1',name:'프로젝트 N'},{id:'P2',name:'다른 프로젝트'}]};
 const events=[];
 const el=(tag,cls,content)=>({tag,cls,content,children:[],attrs:{},append(...nodes){this.children.push(...nodes);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(type,fn){this.onClick=fn;}});
 const ctx={state,el,$:id=>nodes[id]||null,jumpToOpsSection:x=>events.push('jump:'+x),selectTab:x=>events.push('tab:'+x),loadOperationSettings:()=>events.push('refresh')};
 vm.runInNewContext(source+';this.showGuide=renderOperationEmptyGuide',ctx);
 const settings=(enabled,status='NOT_STARTED')=>({settings:{enabled,profileId:'P1',hour:9,minute:0,slackEnabled:false},status:{lastStatus:status,lastRunId:status==='NOT_STARTED'?'':'s1'},slackConfigured:true});
 return {nodes,state,ctx,events,settings,render:(d,r)=>ctx.showGuide(d,r),rows:()=>nodes['ops-next-check-list'].children};
}
const run=(profileId='P1')=>({id:'r1',profileId,status:'SUCCESS'});
test('K1 compact guide belongs to the existing summary and has labeled, responsive, uniform buttons',()=>{
 assert.match(html,/id="ops-next-check" aria-labelledby="ops-next-check-title" hidden/);
 assert.match(html,/id="ops-next-check-list" role="list" aria-live="polite"/);
 assert.match(css,/\.ops-next-check\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.ops-next-check-item \.button\{[^}]*width:166px/);
 assert.match(css,/height:36px/);
 assert.match(css,/@media\(max-width:650px\)\{\.ops-next-check-item/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
});
test('K2 schedule OFF and zero current-project records are different states, never autopopulated',()=>{
 const h=setup();h.render(h.settings(false),{runs:[]});
 assert.equal(h.nodes['ops-next-check'].hidden,false);
 assert.equal(h.rows().length,2);
 assert.match(h.rows()[0].children[0].children[0].content,/꺼져 있습니다/);
 assert.match(h.rows()[1].children[0].children[0].content,/프로젝트 N/);
 h.rows()[0].children[1].onClick();assert.deepEqual(h.events,['jump:settings']);
 h.rows()[1].children[1].onClick();assert.deepEqual(h.events,['jump:settings','tab:dryrun']);
});
test('K3 schedule ON without reservation run explains working-day/app dependency and does not start the run',()=>{
 const h=setup();h.render(h.settings(true),{runs:[run('P1')]});
 assert.equal(h.rows().length,1);
 assert.match(h.rows()[0].children[0].children[1].content,/영업일/);
 assert.match(h.rows()[0].children[0].children[1].content,/앱이 실행 중/);
 assert.equal(h.events.length,0);
});
test('K4 healthy existing reservation and project Run hide guidance entirely',()=>{
 const h=setup();h.render(h.settings(true,'SUCCESS'),{runs:[run('P1')]});
 assert.equal(h.nodes['ops-next-check'].hidden,true);
 assert.equal(h.rows().length,0);
});
test('K5 foreign project data never counts as a Run for current project',()=>{
 const h=setup();h.render(h.settings(true,'SUCCESS'),{runs:[run('P2')]});
 assert.equal(h.rows().length,1);
 assert.match(h.rows()[0].children[0].children[0].content,/프로젝트 N/);
 h.state.selectedId='P2';h.render(h.settings(true,'SUCCESS'),{runs:[run('P2')]});
 assert.equal(h.nodes['ops-next-check'].hidden,true);
});
test('K6 failed Run history is unknown, not zero; retry is explicit read-only',()=>{
 const h=setup();h.render(h.settings(true,'SUCCESS'),null);
 assert.equal(h.rows().length,1);
 assert.match(h.rows()[0].children[0].children[0].content,/확인할 수 없습니다/);
 assert.match(h.rows()[0].children[0].children[1].content,/0건으로 판단하지 않습니다/);
 h.rows()[0].children[1].onClick();assert.deepEqual(h.events,['refresh']);
});
test('K7 guide renderer has no network writes, execution, secret or persistence side effects',()=>{
 assert.doesNotMatch(source,/\bapi\s*\(|\bfetch\s*\(|\bPOST\b|\bPUT\b|\bDELETE\b|localStorage|sessionStorage|executeRun|sendSlack/);
 assert.match(js,/renderOperationEmptyGuide\(d,runResult\)/);
 assert.match(js,/\$\('ops-next-check'\)\.hidden=true;\$\('ops-next-check-list'\)\.replaceChildren\(\)/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
