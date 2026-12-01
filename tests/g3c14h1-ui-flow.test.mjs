/** BUILD_MARKER: JSA_LOCAL_G3C14H1_V1_5_19_20261109 | Launcher and explicit Run UX contracts */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('launcher is a separate entry surface with explicit project entry and setup links',()=>{
 for (const id of ['launcher-screen','launcher-profiles','launcher-enter','launcher-new-profile','launcher-accounts','workspace-layout','workspace-home']) assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(js,/showLauncher\(\);\}catch\(e\)/);
 assert.match(js,/function enterWorkspace/);
 assert.match(css,/#workspace-layout\[hidden\],#launcher-screen\[hidden\]/);
});
test('sidebar prioritizes four tasks and contextual links preserve all secondary views',()=>{
 const sidebar=html.slice(html.indexOf('<aside class="sidebar">'),html.indexOf('</aside>'));
 const primary=['automation','dryrun','operations','config'];
 const positions=primary.map(tab=>sidebar.indexOf('data-tab="'+tab+'"'));
 assert.ok(positions.every(n=>n>=0));
 assert.deepEqual([...positions].sort((a,b)=>a-b),positions);
 for(const tab of ['rules','inspect','history','accounts']){
  assert.doesNotMatch(sidebar,new RegExp('data-tab="'+tab+'"'));
  assert.match(html,new RegExp('data-workspace-view="'+tab+'"'));
 }
 assert.doesNotMatch(sidebar,/data-tab="conditions"|data-tab="composer"/);
});
test('selected Run UI is explicit and preflight is disabled by default',()=>{
 for(const id of ['run-choice','run-context-status','g3c14-check','run-history-shortcut'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/<button(?=[^>]*id="g3c14-check")(?=[^>]*disabled)[^>]*>/);
 assert.match(js,/if\(!state\.runs\.some\(r=>r\.id===state\.selectedRunId&&r\.profileId===state\.selectedId\)\)state\.selectedRunId=null/);
 assert.doesNotMatch(js,/state\.selectedRunId=state\.runs\.find\(r=>r\.profileId===state\.selectedId\)/);
 assert.match(js,/const complete=!!run&&run\.status==='SUCCESS'&&run\.stage==='COMPLETE'/);
 assert.match(js,/const canReview=complete&&run\.runKind==='BASE_RULE_EVAL'/);
 assert.match(js,/function renderSelectedRun\(\)/);
});
test('non-core disclosures remain collapsed and contextual JQL is in raw disclosure',()=>{
 assert.match(html,/<details class="raw-run-info"><summary>실행 원본 정보 · 적용 JQL 보기/);
 const raw=html.slice(html.indexOf('<details class="raw-run-info">'),html.indexOf('</details>',html.indexOf('<details class="raw-run-info">')));
 assert.match(raw,/id="dry-run-scope"/);
 assert.match(html,/<details class="scope-disclosure" id="g3c14-release" open(?:="")?>/);
 assert.match(html,/<details class="advanced-compare"><summary>/);
 assert.match(html,/<details class="core-quickpath-disclosure"><summary>/);
});
