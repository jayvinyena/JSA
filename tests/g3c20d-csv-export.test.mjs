/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | Filtered read-only CSV export acceptance */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {Store} from '../dist/store.mjs';
import {buildCandidateDiffCsv,safeCsvCell,CANDIDATE_CSV_MAX_ROWS} from '../dist/run-candidate-export.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D1 CSV protects spreadsheet formulas, quotes, newlines, BOM and preserves comparison context',()=>{
 assert.equal(safeCsvCell('=HYPERLINK("example")'),`"'=HYPERLINK(""example"")"`);
 assert.equal(safeCsvCell('  -SUM(A1:A2)'),`"'  -SUM(A1:A2)"`);
 assert.equal(safeCsvCell('\t@cmd'),`"'\t@cmd"`);
 assert.equal(safeCsvCell('normal"text'),'"normal""text"');
 const before={id:'11111111-1111-1111-1111-111111111111',createdAt:'2026-11-20T00:00:00Z',projectKey:'DEMO',runKind:'BASE_RULE_EVAL',issueLimit:1000};
 const after={...before,id:'22222222-2222-2222-2222-222222222222',createdAt:'2026-11-23T00:00:00Z'};
 const rows=[{kind:'VALUE_CHANGED',issueKey:'DEMO-7',ruleName:'RULE-001',actionType:'SET_DUE_DATE',field:'dueDate',previousCandidate:'2026-11-20',currentCandidate:'=BAD()'}];
 const csv=buildCandidateDiffCsv({before,after,rows,kind:'VALUE_CHANGED',issueQuery:'demo-7',ruleQuery:'RULE-001',unfilteredTotal:55,kindTotal:55,generatedAt:'2026-11-23T01:00:00Z'});
 assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/"기준 Run ID","11111111-/);assert.match(csv,/"비교 Run ID","22222222-/);
 assert.match(csv,/"내보낸 행","1"/);assert.match(csv,/"일감 키","demo-7"/);
 assert.match(csv,/"후보값 변경","DEMO-7","RULE-001"/);assert.match(csv,/"'=BAD\(\)"/);
 assert.equal(csv.trimEnd().split('\r\n').length,23);
 const empty=buildCandidateDiffCsv({before,after,rows:[],kind:'ALL',issueQuery:'NOPE',ruleQuery:'',unfilteredTotal:55,kindTotal:55});
 assert.match(empty,/"내보낸 행","0"/);
 assert.throws(()=>buildCandidateDiffCsv({before,after,rows:Array.from({length:CANDIDATE_CSV_MAX_ROWS+1},()=>rows[0]),kind:'ALL',issueQuery:'',ruleQuery:'',unfilteredTotal:0,kindTotal:0}),/CSV 내보내기 제한/);
});

test('D2 UI export requires explicit click, uses applied filters, disables on edits/invalid results, remains read-only',()=>{
 const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css');
 for(const id of ['dry-compare-export','dry-compare-export-feedback'])assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);
 assert.match(html,/id="dry-compare-export" disabled/);
 assert.match(js,/exportFiltersApplied\?\{profileId,before,after/);
 assert.match(js,/format:'csv'/);
 assert.match(js,/evidence\.before!==\$\('dry-compare-before'\)\.value/);
 assert.match(js,/dry-compare-export'\)\.addEventListener\('click',exportDryRunCandidateCsv\)/);
 assert.match(js,/dryCompareExportEvidence=null/);
 assert.match(js,/검색 버튼을 눌러 적용한 뒤 CSV/);
 assert.match(css,/dry-compare-export-bar\{display:flex/);
 assert.doesNotMatch(js.slice(js.indexOf('async function exportDryRunCandidateCsv'),js.indexOf('const stageLabels=')),/\/api\/production\/execute|\bPUT\b|\bPOST\b|\bDELETE\b/);
});

test('D3 HTTP CSV exports FULL filtered rows beyond page 40, includes conditions, blocks unsafe requests/writes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c20d-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=new Store(dir),p=store.listProfiles().find(x=>x.sourceMode==='DEMO');assert.ok(p);
 const baseline={rules:['RULE-001','RULE-002'],filters:{},scopeNote:'same-snapshot'};
 const a=store.createDryRun(p,1000,undefined,baseline),db=new DatabaseSync(store.dbFile);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=55 WHERE id=?").run(a.id);
 const b=store.createDryRun(p,1000,undefined,baseline);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=55 WHERE id=?").run(b.id);
 const stmt=db.prepare(`INSERT INTO rule_eval_ledger
  (run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason)
  VALUES (?,?,0,?,'SET_DUE_DATE','dueDate','a',?,'PROPOSED','CANDIDATE','Synthetic')`);
 for(let i=1;i<=55;i++){
   const key='DEMO-'+i,rule=i>45?'RULE-002':'RULE-001';
   stmt.run(a.id,key,rule,'old-'+i);stmt.run(b.id,key,rule,i===55?'=CSV_FORMULA()':'new-'+i);
 }
 db.close();store.close();
 const port=22000+Math.floor(Math.random()*8000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 t.after(()=>child.kill('SIGTERM'));
 let ready=false;for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}
 assert.ok(ready,'local server should start');
 const url=`${origin}/api/runs/candidate-diff?before=${a.id}&after=${b.id}`;
 const csvResponse=await fetch(url+'&format=csv&kind=VALUE_CHANGED');
 assert.equal(csvResponse.status,200);assert.match(csvResponse.headers.get('content-type'),/text\/csv/);
 assert.equal(csvResponse.headers.get('x-jsa-read-only'),'true');assert.equal(csvResponse.headers.get('x-jsa-export-count'),'55');
 assert.equal(csvResponse.headers.get('cache-control'),'no-store');
 assert.match(csvResponse.headers.get('content-disposition'),/attachment/);
 const bytes=Buffer.from(await csvResponse.arrayBuffer());assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');const full=bytes.toString('utf8');assert.ok(full.startsWith('\uFEFF'));assert.match(full,/"내보낸 행","55"/);
 assert.match(full,/"DEMO-55"/);assert.match(full,/"'=CSV_FORMULA\(\)"/);
 const filtered=await fetch(url+'&format=csv&kind=VALUE_CHANGED&issue=demo-55&rule=RULE-002');
 assert.equal(filtered.status,200);assert.equal(filtered.headers.get('x-jsa-export-count'),'1');
 const one=await filtered.text();assert.match(one,/"일감 키","demo-55"/);assert.match(one,/"규칙명","RULE-002"/);
 assert.match(one,/"DEMO-55"/);assert.doesNotMatch(one,/"DEMO-54"/);
 const empty=await fetch(url+'&format=csv&issue=NO-SUCH-KEY');assert.equal(empty.status,200);assert.equal(empty.headers.get('x-jsa-export-count'),'0');
 const badOffset=await fetch(url+'&format=csv&offset=40');assert.equal(badOffset.status,422);
 const badFilter=await fetch(url+'&format=csv&kind=UNKNOWN');assert.equal(badFilter.status,422);
 const badSearch=await fetch(url+'&format=csv&rule='+encodeURIComponent('bad\n'));assert.equal(badSearch.status,422);
 const mismatch=await fetch(`${origin}/api/runs/candidate-diff?before=${a.id}&after=${a.id}&format=csv`);assert.equal(mismatch.status,422);
 const write=await fetch(origin+'/api/production/execute',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui','origin':origin},body:'{}'});assert.equal(write.status,403);
});
