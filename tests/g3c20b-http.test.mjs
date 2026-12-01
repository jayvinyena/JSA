/** BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | candidate diff read-only HTTP integration */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {Store} from '../dist/store.mjs';

const insertRow=(db,id,key,after)=>db.prepare(`INSERT INTO rule_eval_ledger
 (run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason)
 VALUES (?,?,0,'RULE-001','SET_DUE_DATE','dueDate','old',?,'PROPOSED','CANDIDATE','Synthetic')`).run(id,key,after);

test('B5 HTTP returns paged/filterable differences and rejects unsafe comparisons without Jira requests',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-c20b-http-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=new Store(dir);const p=store.listProfiles().find(x=>x.sourceMode==='DEMO');assert.ok(p);
 const baseline={rules:['RULE-001'],filters:{},scopeNote:'same-snapshot'};
 const a=store.createDryRun(p,1000,undefined,baseline);
 const db=new DatabaseSync(store.dbFile);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=2 WHERE id=?").run(a.id);
 const b=store.createDryRun(p,1000,undefined,baseline);
 db.prepare("UPDATE automation_runs SET status='SUCCESS',stage='COMPLETE',proposed_count=2 WHERE id=?").run(b.id);
 insertRow(db,a.id,'DEMO-1','old-target');insertRow(db,a.id,'DEMO-2','removed');
 insertRow(db,b.id,'DEMO-1','new-target');insertRow(db,b.id,'DEMO-3','new');
 db.close();store.close();
 const port=20000+Math.floor(Math.random()*10000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 t.after(()=>child.kill('SIGTERM'));
 let ready=false;
 for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,80));}
 assert.ok(ready,'server starts');
 const prefix=`${origin}/api/runs/candidate-diff?before=${a.id}&after=${b.id}`;
 const normal=await fetch(prefix+'&limit=2');assert.equal(normal.status,200);
 const result=await normal.json();assert.equal(result.readOnly,true);assert.equal(result.productionWritesEnabled,false);
 assert.deepEqual(result.counts,{NEW:1,REMOVED:1,VALUE_CHANGED:1,UNCHANGED:0});
 assert.equal(result.total,3);assert.equal(result.rows.length,2);
 const filtered=await (await fetch(prefix+'&kind=VALUE_CHANGED')).json();assert.equal(filtered.total,1);
 assert.equal(filtered.rows[0].issueKey,'DEMO-1');assert.equal(filtered.rows[0].previousCandidate,'old-target');
 const invalid=await fetch(prefix+'&limit=999');assert.equal(invalid.status,422);
 const same=await fetch(`${origin}/api/runs/candidate-diff?before=${a.id}&after=${a.id}`);assert.equal(same.status,422);
 const write=await fetch(origin+'/api/production/execute',{method:'POST',headers:{'content-type':'application/json','x-jsa-client':'local-ui','origin':origin},body:'{}'});assert.equal(write.status,403);
});
