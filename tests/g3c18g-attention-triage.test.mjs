/** BUILD_MARKER: JSA_LOCAL_G3C18G_V1_5_64_20261117 | read-only UI attention triage */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css');
const server=read('src/server.mts'),domain=read('src/domain.mts');
const segment=js.slice(js.indexOf('function opsRunLabel(value)'),js.indexOf('async function loadOperationSettings()'));
function harness({runs=[],status='NOT_STARTED',lastSlack='전송 기록 없음',enabled=false,slackEnabled=false,slackConfigured=true,selectedId='P1'}={}){
 const ids=['ops-attention-list','ops-attention-count','ops-attention-boundary'];
 const nodes=Object.fromEntries(ids.map(k=>[k,{textContent:'',dataset:{},hidden:true,children:[],replaceChildren(...items){this.children=items;},append(...items){this.children.push(...items);},scrollIntoView(){this.scrolled=true}}]));
 nodes['ops-form']={scrollIntoView(opts){this.opts=opts;}};
 const el=(tag,cls,content)=>({tag,cls,content,children:[],dataset:{},attributes:{},append(...children){this.children.push(...children);},setAttribute(key,value){this.attributes[key]=value;},addEventListener(type,fn){if(type==='click')this.click=fn;}});
 const state={profiles:[{id:'P1',name:'첫 프로젝트'},{id:'P2',name:'다른 프로젝트'}],selectedId,selectedRunId:null};
 const ctx={$:id=>nodes[id]||null,state,el,format:()=> '2026.11.17 14:30',loadOperationSettings:()=>{ctx.refreshes=(ctx.refreshes||0)+1;},selectTab:tab=>{ctx.nav=tab;}};
 vm.runInNewContext(segment+';this.renderAttention=renderOperationAttention;',ctx);
 const d={settings:{enabled,profileId:'P1',hour:8,minute:30,slackEnabled},status:{lastStatus:status,lastMessage:'상태를 확인하세요',lastSlot:'2026-11-17',lastRunId:''},running:false,lastSlack,slackConfigured};
 return {ctx,state,nodes,d,render:(data=d,history={runs})=>ctx.renderAttention(data,history)};
}
const run=(id,status,profileId='P1',other={})=>({id,status,profileId,projectKey:profileId==='P1'?'DEMO':'OTHER',stage:'EVALUATE',createdAt:'2026-11-17T05:30:00Z',...other});
test('new triage region belongs to existing operations overview; no extra page or endpoint',()=>{
 assert.match(html,/id="ops-attention-title">확인이 필요한 항목/);
 for(const key of ['ops-attention-count','ops-attention-list','ops-attention-boundary']) assert.match(html,new RegExp('id="'+key+'"'));
 assert.match(css,/\.ops-attention-list\{display:grid/);
 assert.doesNotMatch(segment,/\bapi\(|\bfetch\(|XMLHttpRequest|localStorage|sessionStorage|\bPOST\b|\bPUT\b|\bDELETE\b/);
 assert.match(server,/productionWritesEnabled:false/);assert.match(server,/writeJson\(res,403/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
});
test('no fault stays neutral and uses the selected project, never counts foreign runs',()=>{
 const h=harness({runs:[run('foreign','ERROR','P2'),run('good','SUCCESS')]});h.render();
 assert.equal(h.nodes['ops-attention-count'].textContent,'0건');
 assert.match(h.nodes['ops-attention-list'].children[0].content,/확인이 필요한 항목이 없습니다/);
 assert.equal(h.nodes['ops-attention-boundary'].hidden,true);
});
test('schedule blocked and Slack failure navigate only to existing settings, no action executed',()=>{
 const h=harness({status:'BLOCKED',lastSlack:'2026-11-17 · 예약 · 전송 실패',slackEnabled:true});h.render();
 assert.equal(h.nodes['ops-attention-count'].textContent,'2건');
 const rows=h.nodes['ops-attention-list'].children;
 assert.match(rows[0].children[0].children[0].content,/예약 실행/);
 assert.match(rows[1].children[0].children[0].content,/Slack/);
 rows[0].children[1].click();rows[1].children[1].click();
 assert.equal(h.nodes['ops-form'].opts.block,'start');
 assert.equal(h.ctx.nav,undefined);
});
test('paused run opens only matching project Run; scheduled duplicate is suppressed',()=>{
 const h=harness({runs:[run('own','PAUSED'),run('foreign','PAUSED','P2')],status:'PAUSED'});
 h.d.status.lastRunId='own';h.render();
 assert.equal(h.nodes['ops-attention-count'].textContent,'1건');
 const row=h.nodes['ops-attention-list'].children[0];
 assert.match(row.children[0].children[0].content,/DEMO · 일시 중단/);
 row.children[1].click();assert.equal(h.state.selectedRunId,'own');assert.equal(h.ctx.nav,'dryrun');
});
test('unknown history is not reported as zero, read-only refresh is available',()=>{
 const h=harness();h.render(h.d,null);
 assert.equal(h.nodes['ops-attention-count'].textContent,'일부 조회 불가');
 assert.match(h.nodes['ops-attention-list'].children[0].children[0].children[0].content,/조회 실패/);
 h.nodes['ops-attention-list'].children[0].children[1].click();assert.equal(h.ctx.refreshes,1);
});
test('run errors and in-progress results are bounded to five rows without losing count',()=>{
 const h=harness({runs:Array.from({length:8},(_,i)=>run('r'+i,i===0?'ERROR':'RUNNING'))});h.render();
 assert.equal(h.nodes['ops-attention-count'].textContent,'8건');
 assert.equal(h.nodes['ops-attention-list'].children.length,5);
 assert.equal(h.nodes['ops-attention-boundary'].hidden,false);
 assert.match(h.nodes['ops-attention-boundary'].textContent,/3건/);
});
test('out-of-order operations requests guarded by request sequence and profile identity',()=>{
 assert.match(js,/const sequence=\+\+state\.operationsRequestSequence,selectedProfileId=state\.selectedId/);
 assert.ok((js.match(/sequence!==state\.operationsRequestSequence\|\|selectedProfileId!==state\.selectedId/g)||[]).length>=3);
 assert.match(js,/ops-attention-list'\)\.replaceChildren\(el\('p'/);
});
