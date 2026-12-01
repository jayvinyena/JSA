/** BUILD_MARKER: JSA_LOCAL_G3C16K_V1_5_48_20261116 | ephemeral selection and CSV */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root = new URL('../',import.meta.url);
const js = readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const start=js.indexOf('function composerSelectedReviewRows(');
const end=js.indexOf('function renderComposerReviewSelectionUI(',start);
const csvStart=js.indexOf('function composerCsvCell(');
const csvEnd=js.indexOf('function validatedComposerExportSnapshot(',csvStart);
assert.ok(start>=0&&end>start&&csvStart>=0&&csvEnd>csvStart);
const ctx={};
vm.runInNewContext(js.slice(start,end)+js.slice(csvStart,csvEnd)+'\nthis.select=composerSelectedReviewRows;this.selectedCsv=buildComposerSelectedReviewCsv;this.fullCsv=buildComposerReviewCsv',ctx);
const result={mode:'JIRA_READ_ONLY',scopeComplete:false,partial:true,sampleCount:250,referenceDate:'2026-11-16',scopeJql:'project = DEMO',matchCount:8,changeIssueCount:3,unchangedIssueCount:5,rows:[
 {issueKey:'DEMO-1',summary:'=CMD()',changes:[{description:'라벨 추가',before:'a',after:'a, new',changed:true},{description:'필드 복사',before:'',after:'-',changed:false}]},
 {issueKey:'DEMO-2',summary:'레벨',changes:[{description:'상태 전환',before:'진행 중',after:'완료',changed:true}]},
 {issueKey:'DEMO-3',summary:'다른 일감',changes:[{description:'라벨 추가',before:'',after:'review',changed:true}]}
]};
const snap={projectKey:'DEMO',ruleName:'검수',result};
test('selection is by issue key and keeps preview order, regardless of selection insertion order',()=>{
 const selected=ctx.select(result.rows,new Set(['DEMO-3','DEMO-1']));
 assert.deepEqual(Array.from(selected,x=>x.issueKey),['DEMO-1','DEMO-3']);
 assert.equal(ctx.select(result.rows,new Set(['missing'])).length,0);
});
test('selected export only contains chosen issues, every action for each issue, and honest source scope',()=>{
 const output=ctx.selectedCsv(snap,new Set(['DEMO-1']));
 assert.ok(output.startsWith('\uFEFF'));
 assert.ok(output.endsWith('\r\n'));
 assert.match(output,/"선택된 검토 일감","1"/);
 assert.match(output,/"선택된 작업 행","2"/);
 assert.match(output,/"부분 조회 \/ 전체 건수 미확정"/);
 assert.match(output,/"실제 Jira 변경","0"/);
 assert.match(output,/"자료 구분","선택된 상세 일감만 \/ 원본 전체 결과 아님"/);
 assert.equal((output.match(/"DEMO-1"/g)||[]).length,2);
 assert.doesNotMatch(output,/"DEMO-2"/);
 assert.doesNotMatch(output,/"DEMO-3"/);
 assert.match(output,/"'=CMD\(\)"/);
});
test('empty selection is rejected and the full snapshot formatter is unaffected',()=>{
 assert.throws(()=>ctx.selectedCsv(snap,new Set()),/먼저 선택/);
 const full=ctx.fullCsv(snap);
 assert.match(full,/"DEMO-1"/);
 assert.match(full,/"DEMO-2"/);
 assert.match(full,/"DEMO-3"/);
});
test('malformed preview cannot select a detail row beyond 50 or fabricate selected entries',()=>{
 const many=Array.from({length:51},(_,i)=>({issueKey:`DEMO-${i+1}`,summary:'test',changes:[{description:'test',before:'',after:'',changed:false}]}));
 assert.equal(ctx.select(many,new Set(['DEMO-51'])).length,0);
 assert.throws(()=>ctx.selectedCsv({...snap,result:{...result,rows:many}},new Set(['DEMO-51'])),/먼저 선택/);
});
test('UI reset, stale-preview guard and write block remain intact',()=>{
 for(const id of ['composer-review-selection','composer-review-selection-count','composer-review-select-visible','composer-review-selection-clear','composer-review-selection-export'])assert.ok(html.includes(`id="${id}"`));
 assert.match(html,/id="composer-review-selection"[^>]*hidden/);
 assert.match(js,/state\.composerReviewSelection\.clear\(\);state\.composerReviewIsJira=false/);
 assert.match(js,/const snap=validatedComposerExportSnapshot\(\)/);
 assert.match(js,/snap\.profileId!==state\.selectedId\|\|snap\.signature!==composerSignature\(\)/);
 assert.match(js,/renderComposerReviewSelectionUI\(\)/);
 assert.match(js,/JSA_DRYRUN_SELECTION/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
