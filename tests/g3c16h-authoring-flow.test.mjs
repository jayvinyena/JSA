/** BUILD_MARKER: JSA_LOCAL_G3C16H_V1_5_42_20261111 | UX status-only test, no Jira write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');

test('new progress strip and result jump appear exactly once next to composer save/preview',()=>{
 for(const id of ['composer-flow-strip','composer-flow-draft','composer-flow-preview','composer-flow-advisory','composer-flow-draft-text','composer-flow-preview-text','composer-flow-advisory-text','composer-result-jump','composer-result-section']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 }
 const composer=html.slice(html.indexOf('data-automation-mode="composer"'));
 const order=['id="composer-flow-strip"','id="composer-validate"','id="composer-result-jump"','id="composer-save"','id="composer-validation-feedback"','id="composer-result-section"'].map(s=>composer.indexOf(s));
 assert.ok(order.every(x=>x>=0));assert.deepEqual(order,[...order].sort((a,b)=>a-b));
 assert.match(html,/id="composer-flow-strip"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(html,/id="composer-result-section" tabindex="-1"/);
 assert.match(css,/@media\(max-width:700px\).*composer-flow-strip/);
});

test('saved/edited/preview/advisory state is derived from current rule, never an approval',()=>{
 const start=js.indexOf('function composerSignature(){');
 const end=js.indexOf('function renderComposerPreview(){',start);
 assert.ok(start>=0&&end>start);
 const nodes=Object.fromEntries(['composer-flow-draft','composer-flow-draft-text','composer-flow-preview','composer-flow-preview-text','composer-flow-advisory','composer-flow-advisory-text','composer-result-jump','composer-export-csv','composer-export-note','composer-export-panel'].map(id=>[id,{dataset:{},textContent:'',hidden:true}]));
 let rule={profileId:'demo',name:'테스트 룰',actions:[{type:'ADD_LABEL',value:'test'}]};
 const state={composerSavedSignature:null,composerPreviewSignature:null,composerPreviewIsJira:false,composerAdvisorySignature:null,composerAdvisoryCount:0,composerValidationPending:false,composerExportSnapshot:null,selectedId:'demo'};
 const get=(id)=>nodes[id];
 const funcs=new Function('state','$','draftComposer',js.slice(start,end)+';return {composerSignature,renderComposerFlow};')(state,get,()=>rule);
 funcs.renderComposerFlow();
 assert.equal(nodes['composer-flow-draft-text'].textContent,'초안 미저장');
 assert.equal(nodes['composer-result-jump'].hidden,true);
 state.composerSavedSignature=funcs.composerSignature();funcs.renderComposerFlow();
 assert.equal(nodes['composer-flow-draft-text'].textContent,'현재 내용 저장됨');
 state.composerValidationPending=true;funcs.renderComposerFlow();
 assert.equal(nodes['composer-flow-preview'].dataset.state,'pending');
 state.composerValidationPending=false;state.composerPreviewSignature=funcs.composerSignature();state.composerPreviewIsJira=true;
 funcs.renderComposerFlow();
 assert.equal(nodes['composer-result-jump'].hidden,false);
 assert.equal(nodes['composer-flow-preview-text'].textContent,'현재 내용 검증 완료');
 assert.equal(nodes['composer-export-csv'].hidden,true); // CSV requires current validated snapshot
 state.composerExportSnapshot={profileId:'demo',signature:funcs.composerSignature()};funcs.renderComposerFlow();
 assert.equal(nodes['composer-export-csv'].hidden,false);
 assert.equal(nodes['composer-export-panel'].hidden,false);
 state.composerAdvisorySignature=funcs.composerSignature();state.composerAdvisoryCount=2;
 funcs.renderComposerFlow();
 assert.match(nodes['composer-flow-advisory-text'].textContent,/표본 2건 확인/);
 assert.match(nodes['composer-flow-advisory-text'].textContent,/실행 승인 아님/);
 rule={...rule,actions:[{type:'ADD_LABEL',value:'changed'}]};funcs.renderComposerFlow();
 assert.equal(nodes['composer-flow-draft-text'].textContent,'수정 내용 미저장');
 assert.equal(nodes['composer-result-jump'].hidden,true);
 assert.equal(nodes['composer-export-csv'].hidden,true); // modified rule must never export stale CSV
 assert.equal(nodes['composer-export-panel'].hidden,true);
 assert.notEqual(nodes['composer-flow-advisory'].dataset.state,'done');
});

test('preview invalidation, saved draft reload and production write blockade remain separate',()=>{
 assert.match(js,/state\.composerPreviewSignature=null;state\.composerPreviewIsJira=false;state\.composerAdvisorySignature=null/);
 assert.match(js,/state\.composerSavedSignature=composerSignature\(\)/);
 assert.match(js,/state\.composerSavedSignature=sig;\$\('composer-delete'\)/);
 assert.match(js,/state\.composerPreviewSignature=JSON\.stringify\(request\)/);
 assert.match(js,/if\(revision!==state\.composerPreviewRevision\)return/);
 assert.match(js,/focus\(\{preventScroll:true\}\)/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.doesNotMatch(js,/\/api\/composed-rules\/apply/);
});
