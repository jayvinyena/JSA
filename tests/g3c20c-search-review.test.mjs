/** BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | search across bounded, persisted candidate differences */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {Store} from '../dist/store.mjs';
import {filterCandidateDeltas} from '../dist/run-candidate-diff.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const synthetic=(key,rule,kind='VALUE_CHANGED')=>({kind,issueKey:key,ruleName:rule,actionType:'SET_DUE_DATE',field:'dueDate',previousCandidate:'a',currentCandidate:'b'});

test('C1 search is case-insensitive, combines issue/rule/kind, and preserves evidence',()=>{
 const items=[synthetic('DEMO-101','RULE-001'),synthetic('DEMO-102','RULE-002','NEW'),synthetic('DEMO-103','RULE-001')];
 assert.deepEqual(filterCandidateDeltas(items,'ALL',' demo-10 ','rule-001').map(x=>x.issueKey),['DEMO-101','DEMO-103']);
 assert.deepEqual(filterCandidateDeltas(items,'NEW','demo-','rule-001'),[]);
 assert.deepEqual(filterCandidateDeltas(items,'NEW','','rule-002').map(x=>x.issueKey),['DEMO-102']);
 assert.equal(items.length,3,'unfiltered evidence must remain intact');
});

test('C2 UI has explicit, accessible submit/reset and never searches only visible 40 rows',()=>{
 const html=read('public/index.html'),js=read('public/app.js'),css=read('public/app.css'),server=read('src/server.mts');
 for(const id of ['dry-compare-detail-search','dry-compare-detail-issue','dry-compare-detail-rule','dry-compare-detail-search-submit','dry-compare-detail-search-reset'])
  assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);
 assert.match(html,/id="dry-compare-detail-search" aria-label="변경 후보 검색과 필터"/);
 assert.match(js,/dry-compare-detail-search'\)\.addEventListener\('submit'/);
 assert.match(js,/encodeURIComponent\(issueQuery\)/);
 assert.match(js,/encodeURIComponent\(ruleQuery\)/);
 assert.match(js,/dryCompareDetailOffset=0;/);
 assert.match(js,/profileId!==state\.selectedId/);
 assert.match(js,/dryCompareDetailSequence/);
 assert.match(css,/dry-compare-detail-search\{display:grid/);
 assert.match(server,/filterCandidateDeltas\(result\.items,/);
 assert.match(server,/rows\.slice\(offset,offset\+limit\)/);
 assert.doesNotMatch(js.slice(js.indexOf('async function loadDryRunCandidateDetails'),js.indexOf('const stageLabels=')),/\bPOST\b|\bPUT\b|\bDELETE\b|\/api\/production\/execute/);
});

test('C3 HTTP searches ALL 55 changes before paging, respects filters, rejects malformed queries and writes',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c20c-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=new Store(dir);const p=store.listProfiles().find(x=>x.sourceMode==='DEMO');assert.ok(p);
 const baseline={rules:['RULE-001','RULE-002'],filters:{},scopeNote:'same-snapshot'};
 const a=store.createDryRun(p,1000,undefined,baseline);
 const db=new DatabaseSync(store.dbFile);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=55 WHERE id=?").run(a.id);
 const b=store.createDryRun(p,1000,undefined,baseline);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=55 WHERE id=?").run(b.id);
 const stmt=db.prepare(`INSERT INTO rule_eval_ledger
  (run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason)
  VALUES (?,?,0,?,'SET_DUE_DATE','dueDate','a',?,'PROPOSED','CANDIDATE','Synthetic')`);
 for(let i=1;i<=55;i++){
   const key='DEMO-'+i,rule=i>45?'RULE-002':'RULE-001';
   stmt.run(a.id,key,rule,'old-'+i);stmt.run(b.id,key,rule,'new-'+i);
 }
 db.close();store.close();
 const port=20000+Math.floor(Math.random()*10000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 t.after(()=>child.kill('SIGTERM'));
 let ready=false;for(let i=0;i<65;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}
 assert.ok(ready,'local server should become ready');
 const prefix=`${origin}/api/runs/candidate-diff?before=${a.id}&after=${b.id}`;
 const get=async suffix=>{const res=await fetch(prefix+suffix);return {status:res.status,body:await res.json()};};
 const first=await get('&limit=40');assert.equal(first.status,200);assert.equal(first.body.total,55);assert.equal(first.body.rows.length,40);
 const beyond=await get('&issue=demo-55&rule=RULE-002&limit=40');assert.equal(beyond.status,200);
 assert.equal(beyond.body.total,1);assert.equal(beyond.body.rows[0].issueKey,'DEMO-55');assert.equal(beyond.body.kindTotal,55);
 assert.equal(beyond.body.unfilteredTotal,55);assert.equal(beyond.body.readOnly,true);assert.equal(beyond.body.productionWritesEnabled,false);
 const ruleOnly=await get('&rule=rule-002&limit=40');assert.equal(ruleOnly.body.total,10);
 const combined=await get('&issue=DEMO-5&rule=RULE-002');assert.equal(combined.body.total,6);
 const noMatch=await get('&issue=NOT-FOUND');assert.equal(noMatch.status,200);assert.equal(noMatch.body.total,0);
 const mismatch=await get('&kind=NEW&rule=RULE-002');assert.equal(mismatch.body.total,0);
 const secondPage=await get('&offset=40&limit=40');assert.equal(secondPage.body.rows.length,15);
 const huge=await get('&issue='+'X'.repeat(81));assert.equal(huge.status,422);
 const invalid=await get('&rule='+encodeURIComponent('RULE-001\n'));assert.equal(invalid.status,422);
 const denied=await fetch(origin+'/api/production/execute',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui','origin':origin},body:'{}'});assert.equal(denied.status,403);
});
