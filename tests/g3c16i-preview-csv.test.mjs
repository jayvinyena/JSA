/* BUILD_MARKER: JSA_LOCAL_G3C16I_V1_5_44_20261111 | client-only read-only preview export */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const js=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const begin=js.indexOf('function composerCsvCell(');
const end=js.indexOf('function downloadComposerReviewCsv()',begin);
assert.ok(begin>=0 && end>begin);
const ctx={};
vm.runInNewContext(js.slice(begin,end)+'\nthis.format=buildComposerReviewCsv;this.cell=composerCsvCell;',ctx);
const sample={mode:'JIRA_READ_ONLY',referenceDate:'2026-11-11',sampleCount:250,matchCount:60,changeIssueCount:40,unchangedIssueCount:20,scopeComplete:false,partial:true,hiddenMatchCount:59,rows:[{issueKey:'DEMO-101',summary:'=HYPERLINK("http://bad.example","Open")',changes:[{description:'라벨 추가',before:'+DANGEROUS',after:'@DANGEROUS',changed:true}]}]};

test('read-only CSV records visible detail limit and honestly labels partial scope',()=>{
 const csv=ctx.format({projectKey:'DEMO',ruleName:'검수 규칙',result:sample});
 assert.ok(csv.startsWith('\uFEFF'));
 assert.match(csv,/"조회 범위","부분 조회 \/ 전체 건수 미확정"/);
 assert.match(csv,/"변경 예상","40 이상"/);
 assert.match(csv,/"상세 일감","1"/);
 assert.match(csv,/"상세 생략 일감","59"/);
 assert.match(csv,/"실제 Jira 변경","0"/);
 assert.match(csv,/"검증 완료 일감","0"/);
 assert.match(csv,/"DEMO-101"/);
 assert.equal(csv.split('\r\n').filter(x=>x.includes('"DEMO-101"')).length,1);
});
test('all CSV cells neutralize spreadsheet formulas and quote untrusted Jira values',()=>{
 const csv=ctx.format({projectKey:'=SITE',ruleName:'-SUM(1,1)',result:sample});
 assert.match(csv,/"'=SITE"/);
 assert.match(csv,/"'-SUM\(1,1\)"/);
 assert.match(csv,/"'=HYPERLINK\(""http:\/\/bad.example"",""Open""\)"/);
 assert.match(csv,/"'\+DANGEROUS"/);
 assert.match(csv,/"'@DANGEROUS"/);
 assert.equal(ctx.cell('\r\n\t=EXPLOIT'),'"\'=EXPLOIT"');
 assert.equal(ctx.cell('hello"there'),'"hello""there"');
});
test('DEMO complete scope and no-match CSV remain truthful',()=>{
 const csv=ctx.format({projectKey:'DEMO',ruleName:'예시',result:{...sample,mode:'DEMO',scopeComplete:true,partial:false,sampleCount:8,matchCount:0,changeIssueCount:0,unchangedIssueCount:0,hiddenMatchCount:0,rows:[]}});
 assert.match(csv,/"조회 범위","조회 범위 완료"/);
 assert.match(csv,/"조건 일치","0"/);
 assert.doesNotMatch(csv,/이상/);
});
test('CSV caps detail to 50 issues even if a malformed preview returns more rows',()=>{
 const extended={...sample,hiddenMatchCount:1,rows:Array.from({length:51},(_,i)=>({issueKey:`DEMO-${100+i}`,summary:'표본',changes:[{description:'라벨 추가',before:'',after:'NEW',changed:true}]}))};
 const csv=ctx.format({projectKey:'DEMO',ruleName:'대량 검토',result:extended});
 assert.match(csv,/"상세 일감","50"/);
 assert.doesNotMatch(csv,/"DEMO-150"/);
 assert.match(csv,/"DEMO-149"/);
});
test('conflicting partial metadata never asserts full JQL coverage',()=>{
 const csv=ctx.format({projectKey:'DEMO',ruleName:'부분 조회',result:{...sample,scopeComplete:true,partial:true}});
 assert.match(csv,/"조회 범위","부분 조회 \/ 전체 건수 미확정"/);
});
test('export remains inaccessible without matching current preview and never enables production write',()=>{
 assert.match(html,/id="composer-export-csv"[^>]*hidden/);
 assert.match(html,/id="composer-export-note"[^>]*hidden/);
 assert.match(js,/state\.composerExportSnapshot=null;/);
 assert.match(js,/state\.composerExportSnapshot\?\.signature===sig/);
 assert.match(js,/ruleName:request\.name/);
 assert.match(js,/snap\.profileId!==state\.selectedId\|\|snap\.signature!==composerSignature\(\)/);
 assert.match(js,/state\.composerPreviewSignature!==snap\.signature/);
 assert.match(js,/\/api\/composed-rules\/preview','POST'/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
