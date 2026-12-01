/** BUILD_MARKER: JSA_LOCAL_G3C18F_V1_5_63_20261117 | read-only operational overview, NO Jira Production Write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const from=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=from('public/index.html'),js=from('public/app.js'),css=from('public/app.css'),server=from('src/server.mts'),ops=from('src/operations.mts');
const renderer=js.slice(js.indexOf('function opsRunLabel(value)'),js.indexOf('async function loadOperationSettings()'));
function harness(){
 const ids=['ops-overview-refreshed','ops-overview-schedule','ops-overview-schedule-detail','ops-overview-last','ops-overview-last-detail','ops-overview-last-box','ops-overview-run','ops-overview-run-detail','ops-overview-run-box','ops-overview-attention','ops-overview-attention-detail','ops-overview-attention-box','ops-overview-slack','ops-overview-recent-list','ops-overview-feedback'];
 const nodes=Object.fromEntries(ids.map(k=>[k,{textContent:'',dataset:{},hidden:false,children:[],replaceChildren(){this.children=[]},append(x){this.children.push(x)}}]));
 function el(tag,cls,text){return {tag,cls,text,children:[],attrs:{},append(...items){this.children.push(...items)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.click=fn}}}
 const state={profiles:[{id:'P1',name:'첫 프로젝트',projectKey:'DEMO'},{id:'P2',name:'다른 프로젝트'}],selectedId:'P1',selectedRunId:null};
 const ctx={$:id=>nodes[id],state,el,format:()=>"2026.11.17 14:30:00",selectTab:tab=>{ctx.nav=tab}};
 vm.runInNewContext(renderer+';this.render=renderOperationOverview;',ctx);
 return {ctx,nodes,state};
}
const settings=(enabled=false,lastStatus='NOT_STARTED')=>({settings:{enabled,profileId:enabled?'P1':'',hour:8,minute:30,slackEnabled:false},status:{lastStatus,lastSlot:lastStatus==='NOT_STARTED'?'':'2026-11-17',lastMessage:lastStatus==='SUCCESS'?'읽기 전용 Dry Run 완료':'예약 실행 기록 없음'},lastSlack:'전송 기록 없음',slackConfigured:false});
const runs=[{id:'r2',profileId:'P1',projectKey:'DEMO',status:'PAUSED',stage:'EVALUATE',issueCount:12,createdAt:'2026-11-17T05:30:00Z',runKind:'BASE_RULE_EVAL',lastError:''},{id:'r1',profileId:'P1',projectKey:'DEMO',status:'SUCCESS',stage:'COMPLETE',issueCount:34,createdAt:'2026-11-16T05:30:00Z',runKind:'BASE_RULE_EVAL'},{id:'foreign',profileId:'P2',projectKey:'OTHER',status:'PAUSED',issueCount:10,createdAt:'2026-11-15T05:30:00Z'}];
test('single clear operation overview, 4 grounded metrics, context navigation',()=>{
 assert.equal((html.match(/id="ops-overview-title"/g)||[]).length,1);
 for(const id of ['ops-overview-schedule','ops-overview-last','ops-overview-run','ops-overview-attention','ops-overview-open-runs','ops-overview-settings']) assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(css,/\.ops-overview-grid\{display:grid/);
 assert.match(js,/\$\('ops-overview-open-runs'\)\.addEventListener\('click',\(\)=>selectTab\('dryrun'\)\)/);
 assert.match(js,/\$\('ops-overview-settings'\)\.addEventListener\('click'/);
});
test('disabled schedule is not confused with last successful scheduled run',()=>{
 const {ctx,nodes}=harness();ctx.render(settings(false,'SUCCESS'),{runs});
 assert.equal(nodes['ops-overview-schedule'].textContent,'사용 안 함');
 assert.equal(nodes['ops-overview-last'].textContent,'완료');
 assert.equal(nodes['ops-overview-run'].textContent,'일시 중단 · 재개 가능');
 assert.equal(nodes['ops-overview-attention'].textContent,'1건');
 assert.equal(nodes['ops-overview-recent-list'].children.length,2);
 assert.match(nodes['ops-overview-attention-detail'].textContent,/최근 조회 기록 2건/);
});
test('recent run action opens only selected-project run, without execution',()=>{
 const {ctx,nodes,state}=harness();ctx.render(settings(true,'SUCCESS'),{runs});
 const rows=nodes['ops-overview-recent-list'].children;
 assert.equal(rows.length,2);
 assert.equal(nodes['ops-overview-schedule'].textContent,'사용 중');
 rows[0].children[1].children[0].click();
 assert.equal(state.selectedRunId,'r2');assert.equal(ctx.nav,'dryrun');
 assert.equal(rows[0].children[1].children.length,1,'unfinished Run has only view action');
 assert.equal(rows[1].children[1].children.length,2,'completed Run has view and comparison');
 assert.doesNotMatch(renderer,/\bapi\(|\bfetch\(|localStorage|sessionStorage|XMLHttpRequest|method:\s*['"]POST/);
});
test('missing history is unknown, not zero; success and slack alerts remain separate',()=>{
 const {ctx,nodes}=harness();ctx.render({...settings(true,'SUCCESS'),lastSlack:'2026-11-17 · 예약 · 전송 실패'},null);
 assert.equal(nodes['ops-overview-run'].textContent,'조회 불가');
 assert.equal(nodes['ops-overview-attention'].textContent,'확인 불가');
 assert.equal(nodes['ops-overview-last'].textContent,'완료');
 assert.match(nodes['ops-overview-slack'].textContent,/알림 설정 확인 필요/);
 assert.equal(nodes['ops-overview-feedback'].hidden,false);
});
test('read-only data flows unchanged, actual Jira write path remains blocked',()=>{
 assert.match(js,/api\('\/api\/operations\/settings'\)/);
 assert.match(js,/api\('\/api\/runs'\)/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(ops,/mode:'READ_ONLY'/);
});
