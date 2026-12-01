/** BUILD_MARKER: JSA_LOCAL_G3C16I_H1_V1_5_45_20261111 | anonymized DEMO shape + Windows Excel CSV acceptance */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JiraClient} from '../dist/jira.mjs';
import {validateComposedRule,simulateReadOnlyJiraRule} from '../dist/composed-rules.mjs';

const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const begin=js.indexOf('function composerCsvCell(');
const end=js.indexOf('function downloadComposerReviewCsv()',begin);
assert.ok(begin>0&&end>begin);
const ctx={};
vm.runInNewContext(js.slice(begin,end)+'\nthis.format=buildComposerReviewCsv;this.cell=composerCsvCell;',ctx);
const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersion'};
// Jira field structures recorded from live DEMO READ-ONLY checks; summaries sanitized and no account data included.
const items=[
 {id:'10001',key:'DEMO-7813',fields:{summary:'익명화된 에픽 샘플',status:{name:'진행 중'},components:[{id:'12146',name:'Managing'},{id:'11635',name:'레벨'}],labels:[],customfield_10015:'2026-10-05',duedate:'2026-12-18'}},
 {id:'10002',key:'DEMO-8965',fields:{summary:'익명화된 버그 샘플',status:{name:'완료'},components:[{id:'11969',name:'엔진'}],labels:[],customfield_10015:null,duedate:null}}
];

test('read-only Jira shapes from DEMO produce exact no-op/change CSV counts and JQL evidence',async()=>{
 const requests=[];
 const client=new JiraClient('mock@example.invalid','NO_NETWORK',async(url,opt)=>{
  requests.push({url,method:opt.method});
  return new Response(JSON.stringify({issues:items,isLast:true}),{status:200,headers:{'content-type':'application/json'}});
 });
 const snap=await client.readComposerPreviewIssues(profile,['summary','status','components','labels','customfield_10015','duedate']);
 assert.equal(requests.length,1);assert.equal(requests[0].method,'GET');
 assert.equal(snap.issues[0].components.join(', '),'Managing, 레벨');
 assert.equal(snap.issues[1].components.join(', '),'엔진');
 assert.equal(snap.issues[0].startDate,'2026-10-05');
 const rule=validateComposedRule({profileId:profile.id,name:'컴포넌트 보강',trigger:'MANUAL',match:'ALL',conditions:[],actions:[{type:'ADD_COMPONENT',value:'레벨'}]});
 const preview=simulateReadOnlyJiraRule(rule,snap.issues,snap,'2026-11-11');
 assert.equal(preview.sampleCount,2);assert.equal(preview.matchCount,2);
 assert.equal(preview.changeIssueCount,1);assert.equal(preview.unchangedIssueCount,1);
 assert.equal(preview.rows[0].changes[0].changed,false);
 assert.equal(preview.rows[1].changes[0].changed,true);
 const csv=ctx.format({projectKey:'DEMO',ruleName:rule.name,result:preview});
 assert.ok(csv.startsWith('\ufeff'));
 assert.match(csv,/"조회 일감","2"/);
 assert.match(csv,/"변경 예상","1"/);
 assert.match(csv,/"현재값 변경 없음","1"/);
 assert.match(csv,/"조회 JQL","project = ""DEMO""/);
 assert.match(csv,/"상세 작업 행","2"/);
 assert.match(csv,/"DEMO-7813".*"변경 없음"/);
 assert.match(csv,/"DEMO-8965".*"검증 필요"/);
 assert.equal(preview.appliedCount,0);assert.equal(preview.productionWritesEnabled,false);
});

test('Excel CSV content protects formula-like values and does not invent complete scope',()=>{
 const csv=ctx.format({projectKey:'DEMO',ruleName:'룰',result:{
  mode:'JIRA_READ_ONLY',scopeJql:'project = DEMO',referenceDate:'2026-11-11',sampleCount:250,matchCount:61,changeIssueCount:38,unchangedIssueCount:23,
  partial:true,scopeComplete:false,hiddenMatchCount:60,
  rows:[{issueKey:'DEMO-1',summary:'=HYPERLINK("bad")',changes:[{description:'복사',before:'-EVIL',after:'@EVIL',changed:true}]}]
 }});
 assert.match(csv,/"조회 범위","부분 조회 \/ 전체 건수 미확정"/);
 assert.match(csv,/"변경 예상","38 이상"/);
 assert.match(csv,/"상세 생략 일감","60"/);
 assert.match(csv,/"\x27=HYPERLINK/);
 assert.match(csv,/"\x27-EVIL"/);
 assert.match(csv,/"\x27@EVIL"/);
 assert.equal(csv.split('\r\n').filter(line=>line.startsWith('"DEMO-1"')).length,1);
});

test('Windows CSV acceptance is standalone PowerShell 5.1 launcher and reports exclude raw CSV',()=>{
 const cmd=readFileSync(new URL('../ACCEPTANCE_CSV.cmd',import.meta.url));
 assert.ok(cmd.toString('ascii').includes('\r\n')); // CRLF launcher
 assert.ok(cmd.toString('ascii').includes('powershell.exe -NoProfile -ExecutionPolicy Bypass'));
 assert.equal(cmd.toString('ascii').replace(/\r\n/g,'' ).includes('\n'),false);
 const ps=readFileSync(new URL('../windows/ACCEPTANCE_CSV.ps1',import.meta.url),'utf8');
 assert.match(ps,/CSV_FORMULA_RISK/);
 assert.match(ps,/TextFieldParser/);
 assert.match(ps,/utf8BomAndCrLfChecked/);
 assert.match(ps,/excelVisualInspection='NOT_PERFORMED'/);
 assert.doesNotMatch(ps,/Invoke-RestMethod|Invoke-WebRequest|https:\/\/|\/api\/production\/execute/);
});
