/** BUILD_MARKER: JSA_LOCAL_G3C16J_H1_V1_5_47_20261116 | detailed review-only filtering */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const js=readFileSync(new URL('public/app.js',root),'utf8');
const html=readFileSync(new URL('public/index.html',root),'utf8');
const start=js.indexOf('function filterComposerReviewRows(');
const end=js.indexOf('function renderComposerReviewTable(',start);
assert.ok(start>=0&&end>start);
const ctx={};vm.runInNewContext(js.slice(start,end)+'\nthis.review=filterComposerReviewRows',ctx);
const rows=[
 {issueKey:'DEMO-101',summary:'캐릭터 작업',changes:[{description:'라벨 추가',before:'a',after:'a, review',changed:true},{description:'우선순위 설정',before:'High',after:'High',changed:false}]},
 {issueKey:'DEMO-102',summary:'레벨 작업',changes:[{description:'날짜 이동',before:'2026-11-10',after:'2026-11-10',changed:false}]}
];
const as=(v)=>JSON.parse(JSON.stringify(v));
test('change/no-op filters preserve issue grouping and correct action rows',()=>{
 assert.deepEqual(as(ctx.review(rows,'CHANGED','')).map(x=>[x.issueKey,x.changes.length]),[['DEMO-101',1]]);
 assert.deepEqual(as(ctx.review(rows,'UNCHANGED','')).map(x=>[x.issueKey,x.changes.length]),[['DEMO-101',1],['DEMO-102',1]]);
 assert.deepEqual(as(ctx.review(rows,'ALL','')),rows);
});
test('search by issue or field/action/value (Korean & case insensitive) returns only matching details',()=>{
 assert.deepEqual(as(ctx.review(rows,'ALL','demo-101')).map(x=>x.changes.length),[2]);
 assert.deepEqual(as(ctx.review(rows,'ALL','레벨')).map(x=>x.issueKey),['DEMO-102']);
 assert.deepEqual(as(ctx.review(rows,'ALL','라벨')).map(x=>x.changes[0].description),['라벨 추가']);
 assert.deepEqual(as(ctx.review(rows,'ALL','review')).map(x=>x.issueKey),['DEMO-101']);
 assert.deepEqual(as(ctx.review(rows,'CHANGED','날짜')),[]);
 assert.deepEqual(as(ctx.review(rows,'ALL','미존재')),[]);
});
test('filter does not mutate source and does not change exported CSV snapshot',()=>{
 const original=as(rows);ctx.review(rows,'CHANGED','라벨');ctx.review(rows,'UNCHANGED','우선');assert.deepEqual(rows,original);
 assert.match(js,/const details=result\.rows\.slice\(0,50\)/);
 assert.match(js,/buildComposerReviewCsv\(snap\)/);
 assert.doesNotMatch(js.slice(js.indexOf('function filterComposerReviewRows('),js.indexOf('function composerCsvCell(')),/fetch\(|api\(|downloadComposerReviewCsv/);
});
test('review controls visible only with a preview, and stale preview invalidation hides them',()=>{
 assert.match(html,/id="composer-review-controls" hidden/);
 for(const id of ['composer-review-filter','composer-review-query','composer-review-count','composer-review-reset']) assert.ok(html.includes(`id="${id}"`));
 assert.match(js,/state\.composerReviewRows=null;/);
 assert.match(js,/\$\('composer-review-controls'\)\.hidden=true/);
 assert.match(js,/state\.composerReviewRows=result\.rows/);
 assert.match(js,/renderComposerReviewTable\(\);/);
 assert.match(js,/productionWritesEnabled:false|Jira 변경 0건/);
});
