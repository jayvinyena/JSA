/** BUILD_MARKER: JSA_LOCAL_G3C16K_H1_V1_5_49_20261116 | selection UI & CSV precheck */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const js=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const cmd=readFileSync(new URL('ACCEPTANCE_SELECTION_CSV.cmd',root));
const ps=readFileSync(new URL('windows/ACCEPTANCE_SELECTION_CSV.ps1',root));
const source=[{issueKey:'DEMO-1',summary:'A',changes:[{description:'label',before:'',after:'x',changed:true}]},{issueKey:'DEMO-2',summary:'B',changes:[{description:'label',before:'x',after:'x',changed:false}]},{issueKey:'DEMO-3',summary:'C',changes:[{description:'date',before:'',after:'2026-11-16',changed:true}]}];
const a=js.indexOf('function filterComposerReviewRows(');
const b=js.indexOf('function renderComposerReviewTable(',a);
assert.ok(a>=0&&b>a);
const ids=['composer-review-filter','composer-review-query','composer-review-selection-count','composer-review-selection','composer-review-selection-export','composer-review-selection-clear','composer-review-select-visible'];
function createContext({selection=['DEMO-1','DEMO-3'],query='DEMO-1',mode='ALL'}={}){
 const elements=Object.fromEntries(ids.map(id=>[id,{value:'',disabled:false,textContent:'',dataset:{}}]));
 elements['composer-review-filter'].value=mode;
 elements['composer-review-query'].value=query;
 const ctx={state:{composerReviewRows:source,composerReviewSelection:new Set(selection)},$:(id)=>elements[id]};
 vm.runInNewContext(js.slice(a,b)+'\nthis.renderSelection=renderComposerReviewSelectionUI',ctx);
 return {elements,ctx};
}
test('Selection counter identifies selected issues hidden by current search filter',()=>{
 const {elements,ctx}=createContext();ctx.renderSelection();
 assert.match(elements['composer-review-selection-count'].textContent,/검토 선택 2\/3건/);
 assert.match(elements['composer-review-selection-count'].textContent,/현재 화면 1건/);
 assert.match(elements['composer-review-selection-count'].textContent,/필터 밖 1건/);
 assert.equal(elements['composer-review-select-visible'].disabled,true);
 assert.equal(elements['composer-review-selection-export'].disabled,false);
 assert.match(elements['composer-review-selection-export'].textContent,/2건/);
});
test('Select-visible is available only when there are unselected visible issues',()=>{
 const {elements,ctx}=createContext({selection:['DEMO-1'],query:'DEMO-2'});ctx.renderSelection();
 assert.equal(elements['composer-review-select-visible'].disabled,false);
 assert.match(elements['composer-review-select-visible'].textContent,/현재 표시 1건 선택/);
 assert.equal(elements['composer-review-selection-clear'].disabled,false);
});
test('No selected issues disables CSV download; no search match disables select-visible',()=>{
 const {elements,ctx}=createContext({selection:[],query:'none'});ctx.renderSelection();
 assert.equal(elements['composer-review-selection-export'].disabled,true);
 assert.equal(elements['composer-review-selection-clear'].disabled,true);
 assert.equal(elements['composer-review-select-visible'].disabled,true);
 assert.match(elements['composer-review-selection-count'].textContent,/검토 선택 0\/3건/);
});
test('Windows CMD is ASCII CRLF, PowerShell is UTF8 BOM CRLF with zero Jira requests',()=>{
 assert.equal(cmd.some(byte=>byte>127),false);
 assert.ok(cmd.toString('ascii').includes('powershell.exe -NoProfile -ExecutionPolicy Bypass'));
 assert.equal(cmd.toString('ascii').replace(/\r\n/g,'').includes('\n'),false);
 assert.deepEqual([...ps.subarray(0,3)],[239,187,191]);
 assert.equal(ps.toString('utf8').slice(1).replace(/\r\n/g,'').includes('\n'),false);
 for(const contract of ['JSA LOCAL REVIEW SELECTION','CSV_NOT_REVIEW_ONLY','CSV_SELECTION_COUNT_MISMATCH','CSV_FORMULA_RISK','JSA_DRYRUN_SELECTION_*.csv','excelVisualInspection','productionWritesEnabled=$false']){
  assert.ok(ps.toString('utf8').includes(contract),contract);
 }
 assert.match(html,/필터 밖에 남은 선택도 유지됩니다/);
 assert.match(css,/composer-review-selection\[data-has-selection/);
 assert.doesNotMatch(ps.toString('utf8'),/Invoke-RestMethod|Invoke-WebRequest|editJiraIssue/);
});
