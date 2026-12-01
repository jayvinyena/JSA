/** BUILD_MARKER: JSA_LOCAL_G3C18I_V1_5_66_20261117 | Read-only priority, expand/collapse, project isolation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/app.js'),html=read('public/index.html'),domain=read('src/domain.mts'),server=read('src/server.mts');
const segment=js.slice(js.indexOf('function opsRunLabel(value)'),js.indexOf('async function loadOperationSettings()'));
const run=(id,status,profileId='P1',lastError='')=>({id,status,profileId,lastError,projectKey:profileId==='P1'?'DEMO':'OTHER',stage:'EVALUATE',createdAt:'2026-11-17T06:00:00Z'});
function setup(){
 const ids=['ops-attention-list','ops-attention-count','ops-attention-boundary','ops-attention-toggle','ops-action-guide','ops-action-guide-title','ops-action-guide-text','ops-form'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{hidden:true,dataset:{},textContent:'',attrs:{},children:[],replaceChildren(...x){this.children=x;},append(...x){this.children.push(...x);},setAttribute(k,v){this.attrs[k]=v;},focus(){},scrollIntoView(){}}]));
 const el=(tag,cls,content)=>({tag,cls,content,children:[],dataset:{},append(...x){this.children.push(...x);},setAttribute(){},addEventListener(k,fn){if(k==='click')this.click=fn;}});
 const state={selectedId:'P1',selectedRunId:null,operationsRunGuide:null,operationsAttentionExpanded:false,runs:[],profiles:[{id:'P1',name:'프로젝트 N'},{id:'P2',name:'프로젝트 B'}]};
 const ctx={state,$:id=>nodes[id]||null,el,format:()=> '2026.11.17 15:00',selectTab:tab=>{ctx.tab=tab;},loadOperationSettings:()=>{ctx.refreshed=(ctx.refreshed||0)+1;}};
 vm.runInNewContext(segment+';this.renderAttention=renderOperationAttention;',ctx);
 const d={settings:{profileId:'P1',enabled:true,slackEnabled:false},status:{lastStatus:'NOT_STARTED',lastSlot:'',lastMessage:'',lastRunId:''},lastSlack:'정상',slackConfigured:true,running:false};
 return {ctx,state,nodes,d,render:(runs,d2=d)=>ctx.renderAttention(d2,{runs})};
}
test('I1 new controls remain inside operations, and marker is updated',()=>{
 assert.match(html,/id="ops-attention-toggle"[^>]+aria-controls="ops-attention-list"/);
 assert.match(html,/예약·Slack은 앱 전체, Dry Run은 현재 프로젝트 기준/);
 assert.match(html,/Run 중단 · 진행 확인/);
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
});
test('I2 serious errors precede in-progress and paused warnings, with stable within-severity order',()=>{
 const h=setup();h.render([run('running','RUNNING'),run('paused','PAUSED'),run('error','ERROR')]);
 assert.equal(h.nodes['ops-attention-count'].textContent,'3건');
 const rows=h.nodes['ops-attention-list'].children;
 assert.match(rows[0].children[0].children[0].content,/오류/);
 assert.match(rows[1].children[0].children[0].content,/진행 중/);
 assert.match(rows[2].children[0].children[0].content,/일시 중단/);
 assert.equal(h.nodes['ops-attention-toggle'].hidden,true);
});
test('I3 more and collapse retain same total, allow reaching hidden error-free Run safely',()=>{
 const h=setup();const runs=Array.from({length:8},(_,i)=>run('r'+i,i===0?'ERROR':'PAUSED'));
 h.render(runs);
 assert.equal(h.nodes['ops-attention-list'].children.length,5);
 assert.equal(h.nodes['ops-attention-toggle'].hidden,false);
 assert.equal(h.nodes['ops-attention-toggle'].attrs['aria-expanded'],'false');
 assert.match(h.nodes['ops-attention-boundary'].textContent,/3건/);
 h.nodes['ops-attention-toggle'].onclick();
 assert.equal(h.nodes['ops-attention-list'].children.length,8);
 assert.equal(h.nodes['ops-attention-count'].textContent,'8건');
 assert.equal(h.nodes['ops-attention-toggle'].attrs['aria-expanded'],'true');
 h.nodes['ops-attention-list'].children[7].children[1].click();
 assert.equal(h.state.selectedRunId,'r7');assert.equal(h.ctx.tab,'dryrun');
 h.nodes['ops-attention-toggle'].onclick();
 assert.equal(h.nodes['ops-attention-list'].children.length,5);
 assert.equal(h.nodes['ops-attention-toggle'].attrs['aria-expanded'],'false');
});
test('I4 unknown history is never misrepresented as 0 and never offers irrelevant expansion',()=>{
 const h=setup();h.ctx.renderAttention(h.d,null);
 assert.equal(h.nodes['ops-attention-count'].textContent,'일부 조회 불가');
 assert.equal(h.nodes['ops-attention-toggle'].hidden,true);
 assert.equal(h.nodes['ops-attention-boundary'].hidden,false);
});
test('I5 expansion and context guidance are reset when project changes',()=>{
 assert.match(js,/if\(state\.selectedId!==id\)\{(?:state\.baseRulePending=null;)?(?:uxr3PendingCompare=null;)?(?:hideUxr2Handoff\(\);)?(?:captureDryContext\(\);)?resetDryRunCandidateDetails\(\);state\.operationsAttentionExpanded=false;state\.operationsRecoveryExpanded=false;state\.operationsRecoveryActions=null;const g=\$\('ops-action-guide'\);if\(g\)g\.hidden=true/);
 assert.match(js,/\$\('ops-attention-toggle'\)\.hidden=true/);
 assert.match(js,/sequence!==state\.operationsRequestSequence\|\|selectedProfileId!==state\.selectedId/);
});
test('I6 triage has no new writes or side effects and existing Jira write guard remains',()=>{
 assert.doesNotMatch(segment,/\bapi\s*\(|\bfetch\s*\(|\bPOST\b|\bPUT\b|\bDELETE\b/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
