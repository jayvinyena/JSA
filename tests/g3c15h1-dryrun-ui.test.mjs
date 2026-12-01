/** BUILD_MARKER: JSA_LOCAL_G3C15H1_V1_5_21_20261109 | Dry Run hierarchy and explicit Run context */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
const dry=html.slice(html.indexOf('<section class="panel" data-panel="dryrun" hidden>'),html.indexOf('<section class="panel" data-panel="history" hidden="">'));
const between=(a,b)=>dry.slice(dry.indexOf(a),dry.indexOf(b));
test('three-state workflow replaces simultaneous five-stage layout',()=>{
 const ids=['dry-workflow-screen','dry-history-screen','dry-new-run','dry-history-back','dry-open-check'];
 for(const id of ids)assert.match(dry,new RegExp('id="'+id+'"'));
 for(const phase of ['prepare','execute','review'])assert.match(dry,new RegExp('data-flow-step="'+phase+'"'));
 assert.match(js,/function renderDryFlow\(\)/);
 assert.match(css,/data-flow-phase="prepare"/);
 assert.match(css,/data-flow-phase="review"/);
 assert.match(dry,/id="dry-advanced"/);
});
test('primary action is one-click create and auto-run; advanced controls remain accessible',()=>{
 for(const id of ['dry-rule-select','dry-limit','dry-create','dry-resume-all','dry-stop-auto','dry-next','dry-cancel','dry-progress','run-choice'])assert.match(dry,new RegExp('id="'+id+'"'));
 assert.match(js,/await advanceSelected\(true\)/);
 assert.match(dry,/id="dry-create"[^>]*>Dry Run 실행/);
 assert.match(dry,/class="dry-debug-controls"/);
 assert.match(js,/function chooseDryRun\(runId\)/);
});
test('selected Run drives context, precheck target and readiness; no implicit old-run selection',()=>{
 for(const id of ['g3c14-check','g3c15-recheck','preflight-run-target'])assert.ok(dry.includes('id="'+id+'"'));
 assert.match(js,/function renderSelectedRun\(\)/);
 assert.match(js,/target\.textContent=run\?/);
 assert.match(js,/\$\('g3c14-check'\)\.disabled=!canReview/);
 assert.match(js,/const canReview=complete&&run\.runKind==='BASE_RULE_EVAL'/);
 assert.match(js,/if\(!state\.runs\.some\(r=>r\.id===state\.selectedRunId&&r\.profileId===state\.selectedId\)\)state\.selectedRunId=null/);
});
test('unselected Run clears previous pagination and results',()=>{
 assert.match(js,/\$\('dry-eval-page'\)\.textContent='0건'/);
 assert.match(js,/\$\('dry-eval-prev'\)\.disabled=true/);
 assert.match(js,/\$\('dry-eval-next'\)\.disabled=true/);
 assert.match(js,/Run을 선택하면 평가 결과가 표시됩니다/);
 assert.match(js,/if\(state\.selectedRunId!==id\|\|data\.run\.profileId!==state\.selectedId\)return/);
});
test('results retain full reason via detail, are readable, and advanced tools are visually secondary',()=>{
 assert.match(dry,/id="eval-search"/);assert.match(dry,/id="eval-filter"/);
 assert.match(js,/td\.title=String\(v\|\|''\)/);
 assert.match(dry,/<details class="raw-run-info"><summary>/);
 assert.match(dry,/<details class="scope-disclosure" id="g3c14-release" open(?:="")?>/);
 assert.match(css,/\.run-results-group \.table-wrap thead\{position:sticky/);
 assert.match(css,/\.dry-advanced-stack>summary/);
});
test('production write still not enabled by UI-only update',()=>{
 assert.match(dry,/실제 변경 0건/);
 assert.match(js,/NO Jira production write/);
 assert.doesNotMatch(js,/fetch\(['"]\/rest\/api\/3\/issue\/.*method:['"]PUT/);
});
