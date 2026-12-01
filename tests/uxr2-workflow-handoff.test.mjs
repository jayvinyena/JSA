/** UX-R2 | Save-to-Dry Run explicit navigation, completed-result shortcut, no auto-execution. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const js=read('public/app.js'),html=read('public/index.html'),css=read('public/app.css');
const server=read('src/server.mts');
const section=(a,b)=>{const x=js.indexOf(a),y=js.indexOf(b,x+1);assert.ok(x>=0&&y>x,a);return js.slice(x,y);};
const handoff=section('function hideUxr2Handoff(){','function showAutomationScreen(target){');
function makeHandoff(){
 const nodes={
  'uxr2-handoff':{hidden:true},
  'uxr2-handoff-detail':{textContent:''},
 };
 const state={selectedId:'P1',dryRulePreference:'',activeTab:'automation',uxr2Handoff:null,busy:false,runCreatePending:false};
 const called=[];let dirty=false;
 const ctx={state,$:id=>nodes[id],current:()=>({id:state.selectedId}),isAutomationDirty:()=>dirty,
  selectTab:tab=>{called.push('select:'+tab);state.activeTab=tab;},prepareNewDryRun:()=>called.push('prepare'),
  setDryCreateFeedback:(m,kind)=>called.push(`feedback:${kind}:${m}`),notify:(m,err)=>called.push(`notify:${err}:${m}`)};
 vm.runInNewContext(handoff+';this.show=showUxr2Handoff;this.prepare=prepareSavedRuleDryRun;this.hide=hideUxr2Handoff',ctx);
 return {state,called,ctx,nodes,setDirty:v=>dirty=v};
}
test('R2 handoff is only shown after explicit save, and navigation never runs a Dry Run',()=>{
 const m=makeHandoff();assert.equal(m.nodes['uxr2-handoff'].hidden,true);
 m.ctx.show('composer',{id:'D1'});
 assert.equal(m.nodes['uxr2-handoff'].hidden,false);
 m.ctx.prepare();
 assert.equal(m.state.dryRulePreference,'D1');
 assert.deepEqual(m.called.slice(0,2),['select:dryrun','prepare']);
 assert.equal(m.called.filter(x=>/execute|POST|advanceSelected/.test(x)).length,0);
});
test('R2 base-rule handoff uses base rules and rejects unsaved edits',()=>{
 const m=makeHandoff();m.ctx.show('conditions',{id:'B1'});m.setDirty(true);m.ctx.prepare();
 assert.equal(m.state.dryRulePreference,'');assert.ok(m.called.some(x=>x.startsWith('notify:true:')));
 m.setDirty(false);m.ctx.prepare();assert.equal(m.state.dryRulePreference,'__BASE__');
});
test('R2 project mismatch clears stale handoff without navigation',()=>{
 const m=makeHandoff();m.ctx.show('composer',{id:'D1'});m.state.selectedId='P2';m.ctx.prepare();
 assert.equal(m.state.uxr2Handoff,null);assert.equal(m.nodes['uxr2-handoff'].hidden,true);
 assert.ok(!m.called.some(x=>x.startsWith('select:')));
});
test('R2 navigation provides a result jump only for a completed Run in current project',()=>{
 const nodes={'run-results-heading':{focus:()=>{},scrollIntoView:()=>{}}};
 const state={selectedId:'P1',selectedRunId:'R1',activeTab:'automation',runs:[],dryViewMode:'workflow',busy:false,runCreatePending:false,uxr2DryLocation:'prepare'};
 const called=[];
 const ctx={state,current:()=>({id:state.selectedId}),selectTab:tab=>{state.activeTab=tab;},notify:m=>called.push(m),
  renderDryFlow:()=>called.push('render'),$:id=>nodes[id],requestAnimationFrame:fn=>fn(),showDryHistory:()=>called.push('history'),prepareNewDryRun:()=>called.push('prepare')};
 const body=section('function openUxr1Dry(view){',"for(const button of document.querySelectorAll('[data-uxr1-action]'))");
 vm.runInNewContext(body+';this.open=openUxr1Dry',ctx);
 ctx.open('review');assert.equal(called.length,1);assert.match(called[0],/완료된 Dry Run/);
 state.runs=[{id:'R1',profileId:'P2',status:'SUCCESS',stage:'COMPLETE'}];ctx.open('review');assert.equal(called.length,2);
 state.runs=[{id:'R1',profileId:'P1',status:'SUCCESS',stage:'COMPLETE'}];ctx.open('review');
 assert.equal(state.uxr2DryLocation,'review');assert.ok(called.includes('render'));
 assert.doesNotMatch(body,/\bapi\(|\bfetch\(|\bPOST\b|advanceSelected|createDryRun/);
});
test('R2 visible entry points are unique, keyboard focus and production-write guard remain',()=>{
 assert.equal((html.match(/data-uxr1-action="new-rule"/g)||[]).length,0);
 assert.equal((html.match(/data-ux-new-rule="composer"/g)||[]).length,1);
 for(const id of ['uxr2-handoff','uxr2-handoff-dry','uxr2-result-shortcut'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(html,/id="run-results-heading" tabindex="-1"/);
 assert.match(css,/\.uxr2-handoff\[hidden\]\{display:none!important\}/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
