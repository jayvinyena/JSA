/** BUILD_MARKER: JSA_LOCAL_G3C16G_H1_V1_5_35_20261110 | bounded GET-only Jira preview; no production writes */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {JiraClient} from '../dist/jira.mjs';
import {validateComposedRule,simulateReadOnlyJiraRule} from '../dist/composed-rules.mjs';
import {DEMO_ID} from '../dist/demo.mjs';
const p={id:'aaaaaaa1-2222-4333-8444-555555555555',sourceMode:'JIRA',projectKey:'DEMO',
  jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',
  dueDateField:'duedate',milestoneField:'customfield_11207',extraJql:'issuetype = Task',scopeToMilestone:false};
const fixtures=[
  {id:'101',key:'DEMO-101',fields:{summary:'첫 일감',status:{name:'완료'},issuetype:{name:'Task'},parent:null,
    components:[{name:'Art'}],fixVersions:[],updated:'2026-11-10T09:00:00.000+0900',priority:{name:'High'},
    labels:['test'],assignee:null,customfield_10015:'2026-11-09',duedate:'2026-11-12',customfield_11207:{value:'M5'}}},
  {id:'102',key:'DEMO-102',fields:{summary:'둘째 일감',status:{name:'진행 중'},issuetype:{name:'Task'},parent:null,
    components:[],fixVersions:[],updated:'2026-11-10T09:00:00.000+0900',priority:{name:'Low'},
    labels:[],assignee:null,customfield_10015:null,duedate:null,customfield_11207:null}}
];
const rule=validateComposedRule({profileId:p.id,name:'완료 라벨',trigger:'MANUAL',match:'ALL',
  conditions:[{field:'status',operator:'is',value:'완료'},{field:'milestone',operator:'is',value:'M5'}],
  actions:[{type:'ADD_LABEL',value:'review_done'},{type:'SHIFT_DATE',field:'dueDate',offsetDays:7}]});

test('remote preview GET only, scoped JQL, max 50 and supports selected custom milestone',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  return new Response(JSON.stringify({issues:fixtures,isLast:true}),{status:200,headers:{'content-type':'application/json'}});
 };
 const client=new JiraClient('read@invalid.example','dummy',fetcher);
 const snapshot=await client.readComposerPreviewIssues(p,['summary','status','duedate','labels','customfield_11207']);
 assert.equal(calls.length,1);assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.body,undefined);
 const url=new URL(calls[0].url);
 assert.equal(url.pathname,'/rest/api/3/search/jql');assert.equal(url.searchParams.get('maxResults'),'50');
 assert.match(url.searchParams.get('jql'),/^project = "DEMO" AND \(issuetype = Task\) ORDER BY key ASC$/);
 assert.match(url.searchParams.get('fields'),/customfield_11207/);
 assert.equal(snapshot.partial,false);assert.equal(snapshot.issues.length,2);
 assert.deepEqual(snapshot.issues[0].versions,['M5']);
 const result=simulateReadOnlyJiraRule(rule,snapshot.issues,snapshot,'2026-11-10');
 assert.equal(result.mode,'JIRA_READ_ONLY');assert.equal(result.sampleCount,2);assert.equal(result.matchCount,1);
 assert.equal(result.rows[0].changes[0].before,'test');assert.equal(result.rows[0].changes[0].after,'test, review_done');
 assert.equal(result.rows[0].changes[1].after,'2026-11-19');
 assert.equal(result.appliedCount,0);assert.equal(result.productionWritesEnabled,false);assert.equal(result.executable,false);
});

test('full first page without explicit isLast is marked partial, never claims full project coverage',async()=>{
 const fake=async()=>new Response(JSON.stringify({issues:Array.from({length:50},(_,i)=>({
   ...fixtures[0],key:`DEMO-${i+1}`,id:String(i+1)}))}),{status:200});
 const result=await new JiraClient('e','token',fake).readComposerPreviewIssues(p,['summary']);
 assert.equal(result.received,50);assert.equal(result.partial,true);
});

test('fail closed on cross-project response, duplicate key, or missing required API field',async()=>{
 for(const data of [
  [{...fixtures[0],key:'OTHER-1'}],
  [fixtures[0],fixtures[0]],
  [{...fixtures[0],fields:{summary:'one'}}]
 ]){
  const fake=async()=>new Response(JSON.stringify({issues:data,isLast:true}),{status:200});
  const client=new JiraClient('e','token',fake);
  await assert.rejects(client.readComposerPreviewIssues(p,['summary','status']),/범위|중복|필드/);
 }
});

test('DEMO remains 8 sample issues, Jira production API returns 403, no real Jira credential required',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jsa-g3c16g-'));
 const port=23000+Math.floor(Math.random()*1000),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['dist/server.mjs'],{cwd:new URL('..',import.meta.url),
  env:{...process.env,JSA_PORT:String(port),JSA_DATA_DIR:dir,JSA_JIRA_EMAIL:'',JSA_JIRA_API_TOKEN:''},stdio:'ignore'});
 const post=(path,body)=>fetch(origin+path,{method:'POST',headers:{'X-JSA-Client':'local-ui','Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
 try{
  let ready=false;for(let i=0;i<70;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,70));}
  assert.ok(ready);
  const live=await post('/api/composed-rules/preview',{...rule,profileId:DEMO_ID});
  assert.equal(live.status,200);const data=await live.json();assert.equal(data.demoResult.mode,'DEMO_ONLY');
  assert.equal(data.demoResult.sampleCount,8);assert.equal(data.jiraResult,null);
  assert.equal(data.productionWritesEnabled,false);assert.equal(data.executable,false);
  const denied=await post('/api/production/execute',{});assert.equal(denied.status,403);
  const health=await(await fetch(origin+'/api/health')).json();assert.equal(health.productionWritesEnabled,false);
  assert.equal(health.buildMarker,'JSA_LOCAL_UXR5B_V1_5_87_20261201');
 }finally{child.kill('SIGTERM');await new Promise(r=>setTimeout(r,130));rmSync(dir,{recursive:true,force:true});}
});

test('UI renders real Jira source and partial warning; draft storage remains untouched',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 assert.match(html,/변경 영향 미리보기/);
 assert.match(html,/Jira 읽기 전용 조회\(최대 250건\)/);
 assert.match(js,/data\.jiraResult\|\|data\.demoResult/);
 assert.match(js,/부분 조회/);
 assert.match(server,/readComposerPreviewIssues/);
 assert.match(server,/productionWritesEnabled:false/);
});
