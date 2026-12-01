/** BUILD_MARKER JSA_LOCAL_G3C13_V1_5_17_20261109 | Core UI smoke and regression guards */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('automation rules use one discoverable navigation entry with two composing modes',()=>{
 assert.match(html,/data-tab="automation"/);assert.match(html,/data-automation-switch="conditions"/);assert.match(html,/data-automation-switch="composer"/);
 assert.doesNotMatch(html,/data-tab="conditions"|data-tab="composer"/);
 assert.match(html,/<div class="nav-group-label">업무 메뉴<\/div>/);
 assert.match(html,/data-tab="dryrun"/);
 assert.match(html,/data-automation-mode="conditions"/);assert.match(html,/data-automation-mode="composer"/);
 assert.match(html,/data-workspace-view="rules"/);
});
test('parity UI remains available behind optional advanced disclosure',()=>{
 assert.match(html,/<details class="advanced-compare"><summary>/);
 for(const key of ['g3c7-operating-meta','g3c7-precheck','parity-compare','live-preflight-run'])assert.match(html,new RegExp('id="'+key+'"'));
});
test('default base RULE 001-006 and preserve intentional observation selection',()=>{
 assert.match(js,/dryRulePreference:'__BASE__'/);
 assert.match(js,/old==='__BASE__'\|\|old===''\|\|results.drafts.some/);
 assert.match(js,/dry-rule-select'\)\.addEventListener\('change'/);
});
test('run list uses only currently selected profile without deleting global history',()=>{
 assert.match(js,/visibleRuns=state.runs.filter\(r=>r.profileId===state.selectedId&&/);
 assert.match(js,/for\(const r of visibleRuns\)/);
 assert.match(js,/if\(state.activeTab==='dryrun'\)\{loadDryRuleOptions\(\);loadRuns\(\);\}/);
 assert.match(js,/const response=await api\('\/api\/runs'\)/);
});
test('core quick links are functional and full reasons remain accessible',()=>{
 assert.match(html,/data-quick-tab="accounts"/);assert.match(html,/data-quick-tab="config"/);
 assert.match(js,/document.querySelectorAll\('\[data-quick-tab\]'\)/);
 assert.match(js,/td.title=String\(v\|\|''\)/);
 assert.match(css,/\.eval-reason\{/);
});
