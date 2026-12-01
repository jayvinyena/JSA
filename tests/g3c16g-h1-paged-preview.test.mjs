/** BUILD_MARKER: JSA_LOCAL_G3C16G_H1_V1_5_35_20261110 | token-paged read-only preview */
import test from 'node:test';
import assert from 'node:assert/strict';
import {JiraClient} from '../dist/jira.mjs';
import {simulateReadOnlyJiraRule,validateComposedRule} from '../dist/composed-rules.mjs';
import {readFileSync} from 'node:fs';
const profile={id:'aaaaaaa1-2222-4333-8444-555555555555',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://sample.atlassian.net',
  startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'customfield_11207',
  extraJql:'issuetype = Task',scopeToMilestone:false};
const issue=(i,change={})=>({id:String(i),key:`DEMO-${i}`,fields:{
  summary:`일감 ${i}`,status:{name:'완료'},issuetype:{name:'Task'},parent:null,components:[{name:'Art'}],
  fixVersions:[],updated:'2026-11-10T09:00:00.000+0900',priority:{name:'High'},labels:['keep'],
  assignee:{displayName:'담당자'},customfield_10015:'2026-11-09',duedate:'2026-11-12',
  customfield_11207:{value:'M5'},...change}});
const required=['summary','status','labels','duedate','customfield_11207'];
const rule=validateComposedRule({profileId:'aaaaaaa1-2222-4333-8444-555555555555',name:'라벨 추가',trigger:'MANUAL',match:'ALL',
  conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'checked'}]});
function clientFor(pages,tracker){
 return new JiraClient('read@invalid.example','dummy',async(url,options)=>{
  tracker.push({url:new URL(url),options});
  const idx=tracker.length-1;
  const page=pages[idx]||{issues:[],isLast:true};
  return new Response(JSON.stringify(page),{status:200,headers:{'content-type':'application/json'}});
 });
}
test('three pages: correct token, 50/page, exact count only after last, show 50 detail rows',async()=>{
 const pages=[
  {issues:Array.from({length:50},(_,i)=>issue(i+1)),nextPageToken:'token_A',isLast:false},
  {issues:Array.from({length:50},(_,i)=>issue(i+51)),nextPageToken:'token_B',isLast:false},
  {issues:Array.from({length:20},(_,i)=>issue(i+101)),isLast:true}
 ];
 const calls=[],snap=await clientFor(pages,calls).readComposerPreviewIssues(profile,required);
 assert.equal(calls.length,3);
 assert.ok(calls.every(x=>x.options.method==='GET'&&x.options.body===undefined));
 assert.ok(calls.every(x=>x.url.pathname==='/rest/api/3/search/jql'));
 assert.deepEqual(calls.map(x=>x.url.searchParams.get('maxResults')),['50','50','50']);
 assert.deepEqual(calls.map(x=>x.url.searchParams.get('nextPageToken')),[null,'token_A','token_B']);
 assert.match(calls[0].url.searchParams.get('jql'),/^project = "DEMO" AND \(issuetype = Task\) ORDER BY key ASC$/);
 assert.equal(snap.received,120);assert.equal(snap.pageCount,3);assert.equal(snap.partial,false);
 const r=simulateReadOnlyJiraRule(rule,snap.issues,snap,'2026-11-10');
 assert.equal(r.matchCount,120);assert.equal(r.matchCountExact,true);
 assert.equal(r.shownCount,50);assert.equal(r.hiddenMatchCount,70);
 assert.equal(r.productionWritesEnabled,false);assert.equal(r.appliedCount,0);
});
test('five pages at safety limit remain partial when Jira says there are more',async()=>{
 const pages=Array.from({length:5},(_,index)=>({issues:Array.from({length:50},(_,i)=>issue(index*50+i+1)),isLast:false,nextPageToken:`next${index}`}));
 const calls=[],snap=await clientFor(pages,calls).readComposerPreviewIssues(profile,required);
 assert.equal(snap.received,250);assert.equal(snap.pageCount,5);assert.equal(snap.partial,true);assert.equal(calls.length,5);
 const r=simulateReadOnlyJiraRule(rule,snap.issues,snap);assert.equal(r.matchCount,250);assert.equal(r.matchCountExact,false);
});
test('limit 55 requests 50 then 5 and respects hard bound',async()=>{
 const calls=[],pages=[{issues:Array.from({length:50},(_,i)=>issue(i+1)),nextPageToken:'a',isLast:false},
  {issues:Array.from({length:5},(_,i)=>issue(i+51)),nextPageToken:'b',isLast:false}];
 const snap=await clientFor(pages,calls).readComposerPreviewIssues(profile,required,55);
 assert.equal(snap.received,55);assert.equal(snap.partial,true);
 assert.deepEqual(calls.map(x=>x.url.searchParams.get('maxResults')),['50','5']);
 await assert.rejects(clientFor([],[]).readComposerPreviewIssues(profile,required,251),/최대 250건/);
});
test('no isLast and no token never asserts complete, even for a short page',async()=>{
 const snap=await clientFor([{issues:[issue(1)]}],[]).readComposerPreviewIssues(profile,required);
 assert.equal(snap.partial,true);assert.equal(snap.received,1);
});
test('malformed paging: missing next token, repeated token, conflicting completion fail closed',async()=>{
 const initial={issues:[issue(1)],nextPageToken:'a',isLast:false};
 for(const pages of [
  [{issues:[issue(1)],isLast:false}],
  [initial,{issues:[issue(2)],nextPageToken:'a',isLast:false}],
  [{issues:[issue(1)],nextPageToken:'a',isLast:true}],
  [{issues:[],nextPageToken:'a',isLast:false}],
  [{issues:[issue(1)],isLast:'true'}]
 ])await assert.rejects(clientFor(pages,[]).readComposerPreviewIssues(profile,required),/토큰|마지막 페이지|중간 페이지/);
});
test('cross page duplicate/cross project/required-field omission are rejected',async()=>{
 const initial={issues:[issue(1)],nextPageToken:'a',isLast:false};
 for(const item of [issue(1),{...issue(2),key:'OTHER-2'},issue(2,{status:undefined})]){
  const second=item.fields?.status===undefined?{...item,fields:Object.fromEntries(Object.entries(item.fields).filter(([k])=>k!=='status'))}:item;
  await assert.rejects(clientFor([initial,{issues:[second],isLast:true}],[]).readComposerPreviewIssues(profile,required),/중복|범위|필드/);
 }
});
test('bad label/date/selected milestone types fail rather than silently showing changed values',async()=>{
 for(const [changed,field] of [[{labels:'bad'},'labels'],[{duedate:{value:'2026-11-12'}},'duedate'],
  [{customfield_11207:{bad:'M5'}},'customfield_11207'],[{customfield_10015:'2026-02-30'},'customfield_10015'],
  [{components:[{}]},'components']]){
  await assert.rejects(clientFor([{issues:[issue(1,changed)],isLast:true}],[])
    .readComposerPreviewIssues(profile,[...required,field]),/형식|날짜|마일스톤|이름/);
 }
});
test('fixVersion JQL alias resolves to fixVersions response field',async()=>{
 const calls=[],profileAlias={...profile,milestoneField:'fixVersion'};
 const snap=await clientFor([{issues:[issue(1,{fixVersions:[{name:'M6'}]})],isLast:true}],calls)
  .readComposerPreviewIssues(profileAlias,['fixVersion']);
 assert.ok(calls[0].url.searchParams.get('fields').split(',').includes('fixVersions'));
 assert.equal(calls[0].url.searchParams.get('fields').split(',').includes('fixVersion'),false);
 assert.deepEqual(snap.issues[0].versions,['M6']);
});
test('browser copy distinguishes 250 scan, 50 displayed, partial and exact result',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/읽기 전용 조회\(최대 250건\)/);
 assert.match(app,/hiddenMatchCount/);assert.match(app,/부분 조회/);
 assert.match(app,/현재 JQL 검색 범위를 마지막 페이지까지 조회했습니다/);
});

test('unreferenced malformed custom field cannot break a label-only rule',async()=>{
 const calls=[],snap=await clientFor([{issues:[issue(1,{customfield_11207:{unexpected:true},components:[{}]})],isLast:true}],calls)
  .readComposerPreviewIssues(profile,['summary','labels','status']);
 assert.equal(snap.received,1);assert.equal(snap.partial,false);
 assert.equal(calls[0].url.searchParams.get('fields').includes('customfield_11207'),false);
});
