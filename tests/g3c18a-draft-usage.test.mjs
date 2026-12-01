/** BUILD_MARKER: JSA_LOCAL_G3C18A_V1_5_58_20261117 | focused draft usage UX; no production write */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const app=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const css=readFileSync(new URL('public/app.css',root),'utf8');
const store=readFileSync(new URL('src/store.mts',root),'utf8');
const server=readFileSync(new URL('src/server.mts',root),'utf8');
const classifyCode=app.slice(app.indexOf('function classifyLibraryDrafts('),app.indexOf('function renderUnifiedDraftList(){'));
const context=vm.createContext({});
vm.runInContext(classifyCode+';this.classifyLibraryDrafts=classifyLibraryDrafts;this.draftUsageLabel=draftUsageLabel',context);
const d=(id,rule,at)=>({id,name:id,actionRuleId:rule,profileId:'demo',updatedAt:at,conditions:[],trigger:'MANUAL'});
test('basic RULE: newest listed draft is current Dry Run condition; older drafts remain saved only',()=>{
 const basics=[d('b-new','RULE-001','2026-11-17T10:00:00Z'),d('c-new','RULE-003','2026-11-17T09:59:00Z'),d('b-old','RULE-001','2026-11-16T10:00:00Z')];
 const composed=[{id:'user1',name:'user draft',updatedAt:'2026-11-17T11:00:00Z'}];
 const orig=JSON.stringify({basics,composed});
 const result=JSON.parse(JSON.stringify(context.classifyLibraryDrafts(basics,composed)));
 assert.deepEqual(result.map(r=>[r.draft.id,r.usage]),[['b-new','BASE_CURRENT'],['c-new','BASE_CURRENT'],['b-old','BASE_PREVIOUS'],['user1','COMPOSER_DRAFT']]);
 assert.equal(JSON.stringify({basics,composed}),orig);
 assert.match(context.draftUsageLabel('BASE_CURRENT'),/Dry Run 현재 조건/);
 assert.match(context.draftUsageLabel('COMPOSER_DRAFT'),/실행 미연결/);
});
test('tie ordering uses server order to match effective base-rule filter selection',()=>{
 const records=context.classifyLibraryDrafts([d('tie-later-rowid','RULE-002','2026-11-17T09:00:00Z'),d('tie-earlier-rowid','RULE-002','2026-11-17T09:00:00Z')],[]);
 assert.equal(records[0].usage,'BASE_CURRENT');
 assert.equal(records[1].usage,'BASE_PREVIOUS');
 assert.match(store,/ORDER BY updated_at DESC, rowid DESC/);
 assert.match(store,/if\(!filters\[draft\.actionRuleId\]\)/);
});
test('library state controls and explanation are unambiguous and accessible',()=>{
 for(const id of ['automation-draft-usage','automation-draft-sort','automation-draft-state-count']){
  assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);
 }
 for(const value of ['BASE_CURRENT','BASE_PREVIOUS','COMPOSER_DRAFT','NAME','RECENT'])assert.match(html,new RegExp(`value="${value}"`));
 assert.match(html,/신규 룰 초안.*실제 실행에 연결되지 않습니다/);
 assert.match(css,/data-usage="BASE_CURRENT"/);
 assert.match(css,/max-width:530px/);
 assert.match(app,/\$\('automation-draft-usage'\)\.addEventListener/);
 assert.match(app,/\$\('automation-draft-sort'\)\.addEventListener/);
 assert.match(app,/usageFilter==='ALL'\|\|usage===usageFilter/);
 assert.match(app,/\$\('automation-draft-reset'\)\.disabled=!hasSearch/);
});
test('sorting/filtering are presentation only; no new endpoints, activation or production writes',()=>{
 const start=app.indexOf('function renderUnifiedDraftList(){');
 const end=app.indexOf("$('automation-draft-query').addEventListener",start);
 const render=app.slice(start,end);
 assert.doesNotMatch(render,/\bapi\s*\(/);
 assert.doesNotMatch(render,/localStorage|fetch\s*\(/);
 assert.doesNotMatch(render,/\bstatus\s*:\s*['"]ACTIVE/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
 assert.match(server,/writeJson\(res,403/);
});
