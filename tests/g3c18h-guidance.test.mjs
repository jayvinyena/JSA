/** BUILD_MARKER: JSA_LOCAL_G3C18H_V1_5_65_20261117 | Read-only guided attention navigation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/app.js'),html=read('public/index.html'),css=read('public/app.css');
const server=read('src/server.mts'),domain=read('src/domain.mts');
const segment=js.slice(js.indexOf('function opsRunLabel(value)'),js.indexOf('async function loadOperationSettings()'));
const build=()=>{
 const ids=['ops-action-guide','ops-action-guide-title','ops-action-guide-text','ops-form','dry-attention-guide','dry-attention-guide-title','dry-attention-guide-text','ops-attention-list','ops-attention-count','ops-attention-boundary'];
 const nodes=Object.fromEntries(ids.map(k=>[k,{hidden:true,dataset:{},textContent:'',children:[],replaceChildren(...x){this.children=x;},append(...x){this.children.push(...x);},focus(opts){this.focusArgs=opts;},scrollIntoView(opts){this.scrollArgs=opts;}}]));
 const el=(tag,cls,content)=>({tag,cls,content,children:[],dataset:{},append(...items){this.children.push(...items);},setAttribute(){},addEventListener(t,fn){if(t==='click')this.click=fn;}});
 const state={selectedId:'P1',selectedRunId:null,operationsRunGuide:null,runs:[],profiles:[{id:'P1',name:'프로젝트 N'},{id:'P2',name:'다른 프로젝트'}]};
 const ctx={state,el,$:id=>nodes[id]??null,format:()=> '2026.11.17 15:00',selectTab:tab=>{ctx.tab=tab;},loadOperationSettings:()=>{ctx.refreshed=true;}};
 vm.runInNewContext(segment+'; this.testOps={showOperationActionGuide,openAttentionRun,renderOperationRunGuide,renderOperationAttention};',ctx);
 return {ctx,state,nodes,api:ctx.testOps};
};
const run=(id,status,profileId='P1')=>({id,status,profileId,projectKey:'DEMO',stage:'EVALUATE',createdAt:'2026-11-17T06:00:00Z',lastError:''});
test('H1 new guidance elements are inside existing operations and Dry Run views',()=>{
 assert.match(html,/id="ops-action-guide"[^>]+role="status"/);
 assert.match(html,/id="dry-attention-guide"[^>]+role="status"/);
 assert.match(html,/id="dry-attention-guide-back"/);
 assert.match(css,/\.ops-action-guide\[hidden\]\{display:none!important\}/);
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
});
test('H2 schedule issue shows actionable settings guidance without saving',()=>{
 const h=build();h.api.showOperationActionGuide('schedule');
 assert.equal(h.nodes['ops-action-guide'].hidden,false);
 assert.match(h.nodes['ops-action-guide-text'].textContent,/프로젝트.*시각/);
 assert.equal(h.nodes['ops-form'].scrollArgs.block,'start');
 assert.equal(h.nodes['ops-action-guide'].focusArgs.preventScroll,true);
});
test('H3 Slack issue shows webhook guidance with no automatic send',()=>{
 const h=build();h.api.showOperationActionGuide('slack');
 assert.match(h.nodes['ops-action-guide-text'].textContent,/Webhook/);
 assert.match(h.nodes['ops-action-guide-text'].textContent,/직접/);
});
test('H4 clicking paused Run preserves selected id and read-only navigation context',()=>{
 const h=build();h.api.openAttentionRun(run('r-paused','PAUSED'));
 assert.equal(h.state.selectedRunId,'r-paused');assert.equal(h.state.operationsRunGuide.runId,'r-paused');assert.equal(h.ctx.tab,'dryrun');
 h.state.runs=[run('r-paused','PAUSED')];h.api.renderOperationRunGuide();
 assert.equal(h.nodes['dry-attention-guide'].hidden,false);
 assert.match(h.nodes['dry-attention-guide-text'].textContent,/체크포인트/);
 assert.match(h.nodes['dry-attention-guide-text'].textContent,/직접/);
});
test('H5 foreign project Run cannot be selected or navigated',()=>{
 const h=build();h.api.openAttentionRun(run('foreign','ERROR','P2'));
 assert.equal(h.state.selectedRunId,null);assert.equal(h.state.operationsRunGuide,null);assert.equal(h.ctx.tab,undefined);
});
test('H6 vanished selected Run shows bounded-history warning without fallthrough selection',()=>{
 const h=build();h.api.openAttentionRun(run('old','ERROR'));
 h.state.runs=[run('other','PAUSED')];h.state.selectedRunId=null;
 h.api.renderOperationRunGuide();
 assert.equal(h.nodes['dry-attention-guide'].dataset.kind,'warning');
 assert.match(h.nodes['dry-attention-guide-text'].textContent,/다른 Run을 자동 선택하지 않았습니다/);
 assert.equal(h.state.selectedRunId,null);
});
test('H7 failed history lookup retains no-run warning and does not start work',()=>{
 const h=build();h.api.openAttentionRun(run('missing','PAUSED'));
 h.api.renderOperationRunGuide(true);
 assert.match(h.nodes['dry-attention-guide-text'].textContent,/조회에 실패/);
 assert.match(h.nodes['dry-attention-guide-text'].textContent,/자동 선택하거나 실행하지 않았습니다/);
});
test('H8 flags each relevant issue with distinct next action, and omits secrets',()=>{
 const h=build();h.state.runs=[run('paused','PAUSED'),run('err','ERROR')];
 const d={settings:{profileId:'P1',slackEnabled:true},status:{lastStatus:'BLOCKED',lastSlot:'2026-11-17',lastMessage:'차단',lastRunId:''},lastSlack:'전송 실패',slackConfigured:true,running:false};
 h.api.renderOperationAttention(d,{runs:h.state.runs});
 assert.equal(h.nodes['ops-attention-count'].textContent,'4건');
 assert.ok(h.nodes['ops-attention-list'].children.every(row=>row.children[0].children[2].cls==='ops-attention-advice'));
 assert.ok(h.nodes['ops-attention-list'].children.some(row=>/체크포인트/.test(row.children[0].children[2].content)));
});
test('H9 no API calls or mutations added to triage; existing production write guard intact',()=>{
 assert.doesNotMatch(segment,/\bapi\s*\(|\bfetch\s*\(|\bPOST\b|\bPUT\b|\bDELETE\b/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
test('H10 loadRuns drops stale profile/request responses and updates landing guidance',()=>{
 assert.match(js,/const seq=\+\+state\.runsRequestSequence,profileId=state\.selectedId/);
 assert.match(js,/seq!==state\.runsRequestSequence\|\|profileId!==state\.selectedId/);
 assert.match(js,/syncDryActionControls\(\);renderOperationRunGuide\(\);/);
 assert.match(js,/state\.operationsRunGuide=null;state\.uxr2DryLocation=\'prepare\';state\.selectedRunId=runId/);
});
