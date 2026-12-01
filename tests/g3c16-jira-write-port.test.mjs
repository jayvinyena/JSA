/** BUILD_MARKER: JSA_LOCAL_G3C16H1_V1_5_24_20261109 | mocked Jira write adapter; server never invokes */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JiraClient,JiraRequestError} from '../dist/jira.mjs';
import {buildExecutionPlan} from '../dist/execution-plan.mjs';
import {executeOneVerifiedMutation} from '../dist/jira-write-executor.mjs';
const profile={projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate'};
const candidate=(type,field,before,after,override={})=>({issueKey:'DEMO-100',actionIndex:1,ruleName:'RULE-001',actionType:type,field,before,after,outcome:'PROPOSED',code:'CANDIDATE',...override});
const mk=(c)=>buildExecutionPlan(profile,{gate:'G3C14_REVIEW_CANDIDATE',blockers:0,runId:'abc',candidateFingerprint:'f'},
 {gate:'G3C15_FIELD_MATCH_REVIEW_ONLY',matched:1,comparedCount:1},[c]).commands[0];
const issue=()=>({key:'DEMO-100',status:'In Progress',startDate:'',dueDate:'',components:['Managing'],versions:[],summary:'',issueType:'Task',parentKey:'',updated:''});
class MemoryJira{
 constructor(){this.record=issue();this.writes=[];this.transitions=[{id:'31',to:'Done'}];this.failToApply=false;}
 async fetchMissingParents(){return [{...this.record,components:[...this.record.components]}];}
 async listAvailableTransitions(){return this.transitions;}
 async resolveProjectComponentIds(_p,names){return names.map(n=>({Managing:'101',FX:'102',UI:'103'})[n]||'bad');}
 async editIssueOnce(_p,key,fields){this.writes.push({key,fields});if(this.failToApply)return;
  if('customfield_10015' in fields)this.record.startDate=fields.customfield_10015;
  if('duedate' in fields)this.record.dueDate=fields.duedate;
  if('components' in fields)this.record.components=fields.components.map(c=>({'101':'Managing','102':'FX','103':'UI'})[c.id]);
 }
 async transitionIssueOnce(_p,key,id){this.writes.push({key,id});if(!this.failToApply)this.record.status='Done';}
}
test('mock date update rechecks before and after and marks verified',async()=>{
 const mock=new MemoryJira();const cmd=mk(candidate('SET_START_DATE','startDate','','2026-11-10'));
 const res=await executeOneVerifiedMutation(mock,profile,cmd);
 assert.equal(res.outcome,'APPLIED_VERIFIED');assert.deepEqual(mock.writes[0].fields,{customfield_10015:'2026-11-10'});
});
test('mock status transition uses ID from permitted transitions, never status field PUT',async()=>{
 const mock=new MemoryJira();const cmd=mk(candidate('TRANSITION_STATUS','status','In Progress','Done'));
 await executeOneVerifiedMutation(mock,profile,cmd);assert.deepEqual(mock.writes,[{key:'DEMO-100',id:'31'}]);
});
test('blocked transitions do not submit a mutation',async()=>{
 const mock=new MemoryJira();mock.transitions=[];
 await assert.rejects(()=>executeOneVerifiedMutation(mock,profile,mk(candidate('TRANSITION_STATUS','status','In Progress','Done'))),/전환/);
 assert.equal(mock.writes.length,0);
});
test('mock components resolve IDs and preserve existing values',async()=>{
 const mock=new MemoryJira();const cmd=mk(candidate('ADD_COMPONENTS','components','Managing','Managing, FX'));
 await executeOneVerifiedMutation(mock,profile,cmd);
 assert.deepEqual(mock.writes[0].fields,{components:[{id:'101'},{id:'102'}]});
});
test('concurrent field drift blocks before any mock write',async()=>{
 const mock=new MemoryJira();mock.record.dueDate='2026-11-14';
 await assert.rejects(()=>executeOneVerifiedMutation(mock,profile,mk(candidate('SET_DUE_DATE','dueDate','','2026-11-15'))),/직전 현재값 불일치/);
 assert.equal(mock.writes.length,0);
});
test('failed post-write verification halts and does not issue a retry',async()=>{
 const mock=new MemoryJira();mock.failToApply=true;
 await assert.rejects(()=>executeOneVerifiedMutation(mock,profile,mk(candidate('SET_DUE_DATE','dueDate','','2026-11-15'))),/목표값을 확인하지 못했습니다/);
 assert.equal(mock.writes.length,1);
});
test('Jira mutation transport accepts empty HTTP 204 without reading JSON',async()=>{
 const requests=[];const fetcher=async(url,opts)=>{requests.push({url,opts});return {ok:true,status:204,headers:new Headers(),json:async()=>{throw Error('should not read 204 json');}};};
 const jira=new JiraClient('fake@example.com','token',fetcher);
 await jira.editIssueOnce(profile,'DEMO-100',{duedate:'2026-11-15'});
 await jira.transitionIssueOnce(profile,'DEMO-100','31');
 assert.deepEqual(requests.map(r=>r.opts.method),['PUT','POST']);
 assert.deepEqual(JSON.parse(requests[1].opts.body),{transition:{id:'31'}});
});
test('Jira mutation transport never automatically retries uncertain 429',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return {ok:false,status:429,headers:new Headers({'retry-after':'1'}),json:async()=>({errorMessages:['limited']})};};
 const jira=new JiraClient('fake@example.com','token',fetcher);
 await assert.rejects(()=>jira.editIssueOnce(profile,'DEMO-100',{duedate:'2026-11-15'}),e=>e instanceof JiraRequestError&&e.status===429);
 assert.equal(calls,1);
});
test('Jira write adapters reject cross project key and unsupported field',async()=>{
 const jira=new JiraClient('fake@example.com','token',async()=>{throw Error('must not call network');});
 await assert.rejects(()=>jira.editIssueOnce(profile,'OTHER-100',{duedate:'2026-11-15'}),/범위 밖/);
 await assert.rejects(()=>jira.editIssueOnce(profile,'DEMO-100',{summary:'unsafe'}),/허용되지 않은/);
});
test('Jira Cloud writer remains unreachable from every production HTTP route',()=>{
 const server=readFileSync(new URL('../src/server.mts',import.meta.url),'utf8');
 assert.doesNotMatch(server,/import.*jira-write-executor/);
 assert.match(server,/\/api\/production\/execute/);
 assert.match(server,/writeJson\(res,403/);
});
