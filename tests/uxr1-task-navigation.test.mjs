/** JSA UX-R1 | Four task roots, contextual access, safe in-memory Dry Run navigation */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('public/index.html',root),'utf8');
const js=readFileSync(new URL('public/app.js',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const domain=readFileSync(new URL('src/domain.mts',root),'utf8');
const portion=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));
test('R1: four primary destinations, all secondary functions remain reachable',()=>{
 const side=html.slice(html.indexOf('<nav class="uxr1-primary-nav"'),html.indexOf('</nav>',html.indexOf('<nav class="uxr1-primary-nav"')));
 const roots=['automation','dryrun','operations','config'];
 assert.deepEqual([...side.matchAll(/data-tab="([a-z]+)"/g)].map(x=>x[1]),roots);
 const second=['rules','history','inspect','accounts'];
 for(const tab of [...roots,...second])assert.match(html,new RegExp('data-panel="'+tab+'"'));
 for(const tab of second)assert.match(html,new RegExp('data-workspace-view="'+tab+'"'));
 assert.match(js,/history:'config'/);
 assert.match(js,/rules:'automation'/);
 assert.match(js,/dataset\.tab===uxr1PrimaryTabs/);
 assert.match(js,/history:\['Jira 조회 기록'/);
});
test('R1: library direct actions and three Dry Run entry points stay explicit and read-only',()=>{
 assert.doesNotMatch(html,/data-uxr1-action=\"new-rule\"/);
 for(const name of ['dry-new','dry-compare','operations','reference'])assert.match(html,new RegExp('data-uxr1-action="'+name+'"'));
 for(const name of ['prepare','review','history','compare'])assert.match(html,new RegExp('data-uxr1-dry="'+name+'"'));
 const logic=portion('function openUxr1Dry(view){',"$('run-history-shortcut').addEventListener");
 assert.match(logic,/selectTab\('dryrun'\)/);
 assert.match(logic,/showDryHistory\(\)/);
 assert.match(logic,/prepareNewDryRun\(\)/);
 assert.doesNotMatch(logic,/\bapi\(|\bfetch\(|\badvanceRun\(|\bcreateRun\(|'POST'|'DELETE'|\/api\/apply/);
});
test('R1: project-scoped context restores only selections, no automatic comparison',()=>{
 const code=portion('const uxr1DryContexts=new Map();','function syncWorkspaceQuickNavigation(tab)');
 const nodes={
  'dry-history-filter':{value:'ALL'},
  'dry-compare-before':{value:'RUN-A',dataset:{}},
  'dry-compare-after':{value:'RUN-B',dataset:{}}
 };
 const state={selectedId:'ONE',selectedRunId:'RUN-X',dryViewMode:'history'};
 const box={state,$:id=>nodes[id],Map};
 vm.runInNewContext(code+';this.capture=captureDryContext;this.restore=restoreDryContext',box);
 box.capture();
 state.selectedId='TWO';state.selectedRunId=null;state.dryViewMode='workflow';
 box.restore('TWO');assert.equal(state.selectedRunId,null);assert.equal(state.dryViewMode,'workflow');
 state.selectedId='ONE';box.restore('ONE');
 assert.equal(state.selectedRunId,'RUN-X');assert.equal(state.dryViewMode,'history');
 assert.equal(nodes['dry-history-filter'].value,'ALL');
 assert.equal(nodes['dry-compare-before'].dataset.uxr1Restore,'RUN-A');
 assert.equal(nodes['dry-compare-after'].dataset.uxr1Restore,'RUN-B');
 assert.doesNotMatch(code,/localStorage|sessionStorage|\bapi\(|\bfetch\(|renderDryRunComparison\(/);
 assert.match(js,/r\.profileId===state\.selectedId\)\)state\.selectedRunId=null/);
});
test('R1: navigation remains accessible; Jira production-write block remains',()=>{
 assert.match(html,/aria-label="주요 업무 메뉴"/);
 assert.match(html,/aria-label="Dry Run 업무 바로 가기"/);
 assert.match(css,/\.uxr1-workstrip-actions \.[^{]*button/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
 assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
});
