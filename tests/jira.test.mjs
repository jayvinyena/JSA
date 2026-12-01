/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 */
import test from 'node:test';import assert from 'node:assert/strict';
import {JiraClient} from '../dist/jira.mjs';import {validateProfile} from '../dist/domain.mjs';
const profile={id:'x',...validateProfile({name:'Demo',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'DEMO',extraJql:'',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',doneStatuses:[],progressStatuses:[],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:[]})};
test('Jira client uses enhanced POST token pagination and read-only requests',async()=>{
 const calls=[];const mock=async(url,options)=>{calls.push({url,options});
  if(url.endsWith('/search/jql')){const body=JSON.parse(options.body);const next=body.nextPageToken;
   return new Response(JSON.stringify(next?{issues:[{key:'DEMO-2',fields:{summary:'Second',issuetype:{name:'Task'},status:{name:'Done'},components:[],fixVersions:[]}}],isLast:true}:{issues:[{key:'DEMO-1',fields:{summary:'First',issuetype:{name:'Epic'},status:{name:'In Progress'},components:[{name:'UI'}],fixVersions:[{name:'M4'}],customfield_10015:'2026-11-01'}}],nextPageToken:'n2',isLast:false}),{status:200,headers:{'Content-Type':'application/json'}});
  }
  if(url.endsWith('/myself'))return new Response(JSON.stringify({displayName:'Tester',accountId:'abc'}),{status:200});
  if(url.endsWith('/project/DEMO'))return new Response(JSON.stringify({name:'DEMO',key:'DEMO'}),{status:200});
  throw new Error('Unexpected path '+url);
 };
 const client=new JiraClient('user@example.com','secret',mock);const me=await client.testConnection(profile);assert.equal(me.projectKey,'DEMO');const out=await client.inspect(profile,10);assert.equal(out.count,2);assert.equal(out.issues[0].startDate,'2026-11-01');assert.equal(out.issues[1].key,'DEMO-2');assert.equal(calls.filter(x=>x.url.endsWith('/search/jql')).length,2);assert.ok(calls.every(x=>x.options.method!=='PUT'&&x.options.method!=='PATCH'&&x.options.method!=='DELETE'));assert.ok(calls.filter(x=>x.url.endsWith('/search/jql')).every(x=>JSON.parse(x.options.body).jql.startsWith('project = "DEMO"')));
});
