/** BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | presentation and navigation contract (no Jira write) */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),css=read('public/app.css'),js=read('public/app.js'),domain=read('src/domain.mts');
test('G3C19E: four operations landmarks remain uniquely accessible and ordered',()=>{
 const headings=['ops-overview-title','ops-records-title','ops-diagnostic-title','ops-settings-title'];
 const sections=['summary','records','diagnostic','settings'];
 let pos=-1;
 for(let i=0;i<headings.length;i++){
  const id=headings[i];
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.equal((html.match(new RegExp('data-ops-section="'+sections[i]+'"','g'))||[]).length,1,sections[i]);
  const next=html.indexOf('id="'+id+'"');assert.ok(next>pos,id);pos=next;
 }
 assert.match(js,/const opsSectionRegions=\[/);
 assert.match(js,/\['diagnostic','\.ops-cluster-diagnostic','ops-diagnostic-title'\]/);
});
test('G3C19E: settings run and Slack panels share full-width 2-to-1 responsive layout',()=>{
 assert.match(html,/<div class="ops-config-grid"><div class="config-block">/);
 assert.match(css,/\.panel\[data-panel="operations"\] #ops-form\{max-width:none/);
 assert.match(css,/\.ops-config-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:1180px\)/);
});
test('G3C19E: navigation is local and read-only; production writes blocked',()=>{
 const section=js.slice(js.indexOf('function updateOpsSectionJump()'),js.indexOf('function selectTab('));
 assert.ok(section.includes('target.focus({preventScroll:true})'));
 assert.ok(section.includes('region.scrollIntoView'));
 assert.doesNotMatch(section,/\b(fetch|api|POST|PUT|DELETE)\s*\(/);
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
});
