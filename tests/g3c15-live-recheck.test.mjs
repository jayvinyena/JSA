/** BUILD_MARKER: JSA_LOCAL_G3C15_V1_5_20_20261109 | read-only field drift unit contracts */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkCurrentFields} from '../dist/live-candidate-recheck.mjs';
import {JiraClient} from '../dist/jira.mjs';
const profile={projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions'};
const issue=(key,overrides={})=>({key,status:'In Progress',startDate:'',dueDate:'',components:[],versions:[],parentKey:'',updated:'',issueType:'Task',summary:'',...overrides});
const candidate=(field,before,after,rest={})=>({issueKey:'DEMO-100',actionIndex:0,ruleName:'RULE-002',actionType:'SET_START_DATE',field,before,after,outcome:'PROPOSED',code:'CANDIDATE',...rest});
const run=(cs,issues)=>checkCurrentFields(profile,cs,issues);
test('unchanged blank start date is a read-only review result, never approval',()=>{
 const r=run([candidate('startDate','—','2026-11-10')],[issue('DEMO-100')]);
 assert.equal(r.gate,'G3C15_FIELD_MATCH_REVIEW_ONLY');assert.equal(r.matched,1);
 assert.equal(r.productionWritesEnabled,false);assert.equal(r.approvalGranted,false);
});
test('changed target date requires new Dry Run',()=>{
 const r=run([candidate('dueDate','2026-11-10','2026-11-12')],[issue('DEMO-100',{dueDate:'2026-11-11'})]);
 assert.equal(r.gate,'G3C15_CURRENT_VALUE_BLOCKED');assert.equal(r.changed,1);
});
test('already at target must not be interpreted as pending mutation',()=>{
 const r=run([candidate('status','In Progress','Done')],[issue('DEMO-100',{status:'Done'})]);
 assert.equal(r.alreadyTarget,1);assert.equal(r.matched,0);
});
test('missing issue remains blocked, not silently ignored',()=>{
 const r=run([candidate('dueDate','','2026-11-12')],[]);
 assert.equal(r.notFound,1);assert.equal(r.gate,'G3C15_CURRENT_VALUE_BLOCKED');
});
test('component comparison is order-insensitive and preserves set semantics',()=>{
 const r=run([candidate('components','UI, Managing','Managing, UI, FX')],[issue('DEMO-100',{components:['Managing','UI']})]);
 assert.equal(r.matched,1);
});
test('combined date candidate compares both fields',()=>{
 const c=candidate('startDate,dueDate','— / —','2026-11-08 / 2026-11-08',{actionType:'SET_COMPLETED_DATE_RANGE'});
 const r=run([c],[issue('DEMO-100',{dueDate:'2026-11-02'})]);
 assert.equal(r.changed,1);
});
test('cross project and duplicate Jira response is rejected',()=>{
 const cs=[candidate('startDate','','2026-11-10')];
 assert.throws(()=>run(cs,[issue('ABC-100')]),/범위/);
 assert.throws(()=>run(cs,[issue('DEMO-100'),issue('DEMO-100')]),/중복/);
});
test('candidate sample always prioritizes drift over unchanged rows',()=>{
 const cs=[candidate('startDate','','2026-11-10'),candidate('dueDate','','2026-11-10')];
 const r=run(cs,[issue('DEMO-100',{dueDate:'2026-11-05'})]);
 assert.equal(r.changed,1);assert.equal(r.sample[0].verdict,'CHANGED');
});
test('Jira fresh key lookup uses only read-oriented search, no mutation endpoint',async()=>{
 const requests=[];
 const fetcher=async(url,opts)=>{requests.push({url,opts});return {ok:true,status:200,json:async()=>({issues:[{key:'DEMO-100',id:'100',fields:{status:{name:'In Progress'},summary:'test',components:[]}}],isLast:true}),headers:new Headers()};};
 const jira=new JiraClient('sample@example.com','sampletoken',fetcher);
 const result=await jira.fetchMissingParents(profile,['DEMO-100']);
 assert.equal(result.length,1);assert.equal(requests.length,1);
 assert.ok(requests[0].url.endsWith('/rest/api/3/search/jql'));
 assert.equal(requests[0].opts.method,'POST');
 const body=JSON.parse(requests[0].opts.body);
 assert.match(body.jql,/key in \("DEMO-100"\)/);
});
test('G3-C15 endpoint and UI are wired and production mutation endpoint stays forbidden',()=>{
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(server,/live-recheck/);
 assert.match(server,/precheck\.gate!=='G3C14_REVIEW_CANDIDATE'/);
 assert.match(server,/keys\.length>300/);
 assert.match(server,/\/api\/production\/execute/);
 assert.match(server,/G3-C16C 모의 승인과 무관하게 Jira Production Write는 차단/);
 assert.match(html,/<button(?=[^>]*id="g3c15-recheck")(?=[^>]*disabled)[^>]*>/);
 assert.match(app,/async function recheckLiveCandidates/);
 assert.match(app,/\$\('g3c15-recheck'\)\.disabled=!ready/);
});
