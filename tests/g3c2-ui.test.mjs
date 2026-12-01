/** BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_1_20261105 | Parity static UI, data migration evidence */
import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
const root=new URL('../',import.meta.url),html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('G3-C2: parity controls have valid DOM IDs, handlers and structured flat class',()=>{
 const ids=['parity-heading','parity-file','parity-input','parity-scope-confirm','parity-compare','parity-export','parity-summary','parity-history','parity-load','parity-diff-only','parity-count','parity-rows'];
 for(const id of ids){assert.match(html,new RegExp('id="'+id+'"'));if(id!=='parity-heading')assert.ok(js.includes("$('"+id+"')"),'unwired '+id);}
 assert.match(html,/data-automation-mode="conditions"/);assert.match(html,/data-automation-mode="composer"/);
 assert.match(html,/RULE-001~006/);assert.match(js,/renderParityReport/);
});
test('G3-C2: additive SQLite parity schema can re-open after the parity table is absent and preserve profiles',t=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-parity-migrate-'));t.after(()=>rmSync(dir,{force:true,recursive:true}));
 let db=new Store(dir),count=db.listProfiles().length;db.close();
 // Simulates an older DB that has no parity_reports, while preserving older tables and project data.
 const {DatabaseSync}=requireSQLite();const sqlite=new DatabaseSync(join(dir,'automation.sqlite'));
 sqlite.exec('DROP TABLE parity_reports;');sqlite.close();
 db=new Store(dir);assert.equal(db.listProfiles().length,count);assert.equal(db.listParityReports('unknown').length,0);db.close();
});
function requireSQLite(){return {DatabaseSync:requireDb};}
import {DatabaseSync as requireDb} from 'node:sqlite';
