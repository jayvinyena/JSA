/** BUILD_MARKER: JSA_LOCAL_G3C16G_H3_V1_5_37_20261111 | Bounded issue advisory focus */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectReadOnlyJiraPreview} from '../dist/preview-issue-advisory.mjs';
import {validateComposedRule} from '../dist/composed-rules.mjs';
import {JiraClient,JiraRequestError} from '../dist/jira.mjs';
const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersion'};
const rule=(actions)=>validateComposedRule({profileId:profile.id,name:'Read-only dry run check',trigger:'MANUAL',match:'ALL',conditions:[],actions});
const issue=(i,patch={})=>({key:`DEMO-${i}`,summary:`일감 ${i}`,status:'Open',issueType:'Task',priority:'Normal',assignee:'',startDate:'2026-11-01',dueDate:'2026-11-11',labels:[],components:[],versions:[],parentKey:'',...patch});
const snapshot=issues=>({issues,scopeJql:'project = DEMO',partial:false,received:issues.length,limit:250,pageCount:1});
const metadata=(ids=['duedate','labels','components','summary'],transitions=[])=>({editableFieldIds:ids,transitions});

test('limits issue checks to first five changed of displayed 50, not all 250',async()=>{
 const calls=[];const input=Array.from({length:120},(_,i)=>issue(i+1));
 const result=await inspectReadOnlyJiraPreview(profile,rule([{type:'SHIFT_DATE',field:'dueDate',offsetDays:2}]),snapshot(input),async key=>{calls.push(key);return metadata();});
 assert.deepEqual(calls,['DEMO-1','DEMO-2','DEMO-3','DEMO-4','DEMO-5']);
 assert.equal(result.reviewedCount,5);assert.equal(result.candidateCount,5);
 assert.equal(result.previewChangedCount,120);assert.equal(result.coverageLimited,true);
 assert.equal(result.productionWritesEnabled,false);assert.equal(result.canExecute,false);assert.equal(result.approvalGranted,false);assert.equal(result.appliedCount,0);
});
test('no-op issue and conditions unmatched do not make metadata requests',async()=>{
 let count=0;
 const r=await inspectReadOnlyJiraPreview(profile,rule([{type:'ADD_LABEL',value:'ready'}]),snapshot([issue(1,{labels:['ready']})]),async()=>{count++;return metadata();});
 assert.equal(count,0);assert.equal(r.previewChangedCount,0);assert.equal(r.reviewedCount,0);
});
test('mixed exact action states: missing editmeta field is unavailable; required workflow is unknown',async()=>{
 const actions=[{type:'SET_FIELD',field:'summary',value:'new summary'},{type:'TRANSITION_STATUS',value:'Done'}];
 const r=await inspectReadOnlyJiraPreview(profile,rule(actions),snapshot([issue(1)]),async()=>metadata(['summary'],[{id:'8',targetStatus:'Done',requiredFields:['resolution']}]));
 assert.equal(r.issues[0].state,'UNKNOWN');assert.equal(r.issues[0].actions[0].state,'CANDIDATE');assert.equal(r.issues[0].actions[1].state,'UNKNOWN');
 assert.match(r.issues[0].actions[1].reason,/resolution/);
 const no=await inspectReadOnlyJiraPreview(profile,rule([{type:'ADD_LABEL',value:'new'}]),snapshot([issue(1)]),async()=>metadata([]));
 assert.equal(no.unavailableCount,1);assert.equal(no.issues[0].state,'UNAVAILABLE');
});
test('same action type with distinct label values keeps original action mapping',async()=>{
 const r=await inspectReadOnlyJiraPreview(profile,rule([{type:'ADD_LABEL',value:'alpha'},{type:'ADD_LABEL',value:'beta'}]),snapshot([issue(1)]),async()=>metadata());
 assert.equal(r.issues[0].actions.length,2);
 assert.equal(r.issues[0].actions[0].state,'CANDIDATE');assert.equal(r.issues[0].actions[1].state,'CANDIDATE');
});
test('Jira 429 stops additional issue lookups, no retry and no permission claim',async()=>{
 const calls=[];
 const result=await inspectReadOnlyJiraPreview(profile,rule([{type:'SHIFT_DATE',field:'dueDate',offsetDays:1}]),snapshot([1,2,3,4,5].map(i=>issue(i))),async key=>{
  calls.push(key);
  if(key==='DEMO-2')throw new JiraRequestError('429 limited',429);
  return metadata();
 });
 assert.deepEqual(calls,['DEMO-1','DEMO-2']);assert.equal(result.stoppedOnRateLimit,true);assert.equal(result.reviewedCount,2);
 assert.equal(result.issues[1].state,'UNKNOWN');assert.equal(result.coverageLimited,true);
});
test('real Jira metadata adapter singleAttempt makes exactly two GETs on success',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({method:options.method,url});
  return new Response(JSON.stringify(url.includes('/editmeta')?{fields:{summary:{}}}:{transitions:[]}),{status:200,headers:{'content-type':'application/json'}});
 };
 const client=new JiraClient('x@example.test','DUMMY',fetcher);
 await client.readComposerIssueMetadata(profile,'DEMO-12',true);
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.method==='GET'));
});
test('singleAttempt never retries 429 when Jira returns rate limit',async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return new Response(JSON.stringify({errorMessages:['limited']}),{status:429,headers:{'content-type':'application/json','retry-after':'1'}})};
 const client=new JiraClient('x@example.test','DUMMY',fetcher);
 await assert.rejects(client.readComposerIssueMetadata(profile,'DEMO-12',true),error=>error.status===429);
 assert.equal(calls,2); // parallel editmeta+transitions, no retries for either
});
test('UI explicit user trigger, result display, and invalidation while composing',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 for(const id of ['composer-issue-advisory','composer-advisory-run','composer-advisory-results','composer-advisory-status'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(js,/lastComposerPreviewRevision/);assert.match(js,/composer-advisory-run'\)\.addEventListener/);
 assert.match(server,/pathname==='\/api\/composed-rules\/verify-preview'/);
 assert.match(server,/issueAdvisoryBusy/);assert.match(server,/readComposerIssueMetadata\(profile,key,true\)/);
 assert.match(server,/pathname==='\/api\/production\/execute'/);
});
test('read-only singleAttempt search uses one GET and does not retry rate limit',async()=>{
 let called=0;
 const client=new JiraClient('x@example.test','DUMMY',async(url,opts)=>{
  called++;assert.equal(opts.method,'GET');assert.match(url,/\/rest\/api\/3\/search\/jql/);
  return new Response(JSON.stringify({errorMessages:['rate limited']}),{status:429,headers:{'content-type':'application/json'}});
 });
 await assert.rejects(client.readComposerPreviewIssues(profile,['summary'],250,true),error=>error.status===429);
 assert.equal(called,1);
});
