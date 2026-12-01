/** BUILD_MARKER: JSA_LOCAL_G3C16G_H6_V1_5_40_20261111 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildIssueAcceptanceEvidence} from '../dist/issue-acceptance.mjs';
import {JiraClient} from '../dist/jira.mjs';
const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersion'};
const makeMeta=(options={})=>({editableFieldIds:['summary','components','customfield_10015','duedate'],fieldDetails:{
 components:{operations:['set','remove'],required:true,schemaType:'array',allowedValues:[{id:'12146',name:'Managing'},{id:'11635',name:'레벨'}]},
 customfield_10015:{operations:['set'],required:false,schemaType:'date',allowedValues:null},
 duedate:{operations:['set'],required:false,schemaType:'date',allowedValues:null},
 ...options.fields},transitions:[{id:'91',targetStatus:'완료',requiredFields:['resolution'],fieldsComplete:true}],...options});
test('live DEMO-like editmeta evidence retains dates, component IDs, required field and resolution',()=>{
 const x=buildIssueAcceptanceEvidence(profile,'DEMO-8965',makeMeta());
 assert.equal(x.fields.find(f=>f.fieldId==='components').required,true);
 assert.equal(x.fields.find(f=>f.fieldId==='components').componentProbes.find(p=>p.name==='Managing').componentId,'12146');
 assert.equal(x.fields.find(f=>f.fieldId==='customfield_10015').schemaType,'date');
 assert.deepEqual(x.transitions[0].requiredFields,['resolution']);
 assert.equal(x.canExecute,false);assert.equal(x.productionWritesEnabled,false);assert.equal(x.appliedCount,0);
});
test('missing operation and schema evidence remains explicit unknown, not inferred',()=>{
 const x=buildIssueAcceptanceEvidence(profile,'DEMO-7813',{editableFieldIds:['components'],fieldDetails:{components:{operations:null,required:null,schemaType:null,allowedValues:null}},transitions:[{id:'1',targetStatus:'완료',requiredFields:[],fieldsComplete:false}]});
 const comp=x.fields.find(f=>f.fieldId==='components');
 assert.equal(comp.operationsKnown,false);assert.equal(comp.required,null);assert.equal(comp.allowedValuesKnown,false);
 assert.equal(x.completeness.incompleteMetadataItems,2);
 assert.equal(x.fields.find(f=>f.fieldId==='duedate').editmetaPresent,false);
});
test('out-of-project and DEMO evidence are rejected before reporting',()=>{
 assert.throws(()=>buildIssueAcceptanceEvidence(profile,'WRONG-123',makeMeta()),/프로젝트/);
 assert.throws(()=>buildIssueAcceptanceEvidence({...profile,sourceMode:'DEMO'},'DEMO-7813',makeMeta()),/Jira 연결/);
});
test('GET-only Jira adapter evidence can be summarized without raw API payload or credentials',async()=>{
 const calls=[];const client=new JiraClient('secret@example.test','VERY_SECRET_TOKEN',async(url,opt)=>{
   calls.push({url,method:opt.method});
   return new Response(JSON.stringify(url.endsWith('/editmeta')?{fields:{components:{operations:['set'],required:true,allowedValues:[{id:'12146',name:'Managing'}],schema:{type:'array'}}}}:
      {transitions:[{id:'91',to:{name:'완료'},fields:{resolution:{required:true,hasDefaultValue:false}}}]}),{status:200,headers:{'content-type':'application/json'}});
 });
 const x=buildIssueAcceptanceEvidence(profile,'DEMO-7813',await client.readComposerIssueMetadata(profile,'DEMO-7813',true));
 assert.deepEqual(calls.map(c=>c.method),['GET','GET']);
 assert.ok(calls[0].url.includes('/editmeta'));assert.ok(calls[1].url.includes('/transitions'));
 const json=JSON.stringify(x);assert.ok(!json.includes('VERY_SECRET_TOKEN'));assert.ok(!json.includes('secret@example.test'));
});
test('UI and PowerShell acceptance scripts are present; no hidden write path',()=>{
 const ui=readFileSync('public/app.js','utf8');const server=readFileSync('src/server.mts','utf8');
 const ps=readFileSync('windows/ACCEPTANCE_READONLY.ps1','utf8');
 assert.match(server,/acceptance:metadata\?buildIssueAcceptanceEvidence/);
 assert.match(ui,/READ-ONLY 편집 근거/);
 assert.match(ps,/Invoke-RestMethod -Method Get/);
 assert.doesNotMatch(ps,/Invoke-RestMethod -Method (Post|Put|Delete|Patch)/i);
 assert.match(ps,/productionWritesEnabled/);
});
