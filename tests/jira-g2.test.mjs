/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | precise Jira page contract */
import test from 'node:test';import assert from 'node:assert/strict';
import {JiraClient} from '../dist/jira.mjs';
import {validateProfile} from '../dist/domain.mjs';
const profile={...validateProfile({name:'Test',projectKey:'ABC',jiraBaseUrl:'https://demo.atlassian.net',extraJql:'',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:[],progressStatuses:[],excludedStatuses:[],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:[]}),id:'x'};
test('fetchIssuePage uses scoped enhanced JQL with frozen fields and tokens, never Jira PUT/PATCH',async()=>{
 const calls=[];
 const client=new JiraClient('demo@example.com','test',async(url,opt)=>{
   calls.push({url,opt});const body=JSON.parse(opt.body);
   assert.equal(body.jql,'project = "ABC" ORDER BY key ASC');assert.equal(body.maxResults,4);
   assert.equal(body.nextPageToken,'opaque-one');
   assert.ok(body.fields.includes('customfield_10015'));
   return new Response(JSON.stringify({issues:[{key:'ABC-7',fields:{summary:'Hello',status:{name:'Done'},issuetype:{name:'Task'},duedate:'2026-11-05'}}],isLast:true}),{status:200,headers:{'content-type':'application/json'}});
 });
 const result=await client.fetchIssuePage(profile,'opaque-one',4);
 assert.equal(result.issues.length,1);assert.equal(result.issues[0].key,'ABC-7');assert.equal(result.isLast,true);
 assert.equal(calls.length,1);assert.equal(calls[0].opt.method,'POST');
 assert.match(calls[0].url,/\/rest\/api\/3\/search\/jql$/);
});
