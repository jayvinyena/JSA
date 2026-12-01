/** BUILD_MARKER: JSA_LOCAL_G3C16G_H5_V1_5_39_20261111 | DEMO read-only acceptance and required-component fail-closed */
import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectReadOnlyJiraPreview} from '../dist/preview-issue-advisory.mjs';
import {validateComposedRule} from '../dist/composed-rules.mjs';
import {JiraClient} from '../dist/jira.mjs';

const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersion'};
const rule=actions=>validateComposedRule({profileId:profile.id,name:'H5 READ ONLY',trigger:'MANUAL',match:'ALL',conditions:[],actions});
const issue=(components=['Managing'])=>({key:'DEMO-7813',summary:'Acceptance sample',status:'진행 중',issueType:'에픽',priority:'High',assignee:'',startDate:'2026-10-05',dueDate:'2026-12-18',labels:[],components,versions:[],parentKey:''});
const snapshot=issues=>({issues,scopeJql:'project = DEMO',partial:false,received:issues.length,limit:250,pageCount:1});
const componentMeta=(required=true,ops=['add','remove','set'])=>({editableFieldIds:['components'],fieldDetails:{components:{operations:ops,allowedValues:[{id:'12146',name:'Managing'},{id:'11635',name:'레벨'}],required,schemaType:'array'}},transitions:[]});
const run=async(actions,components,meta)=>(await inspectReadOnlyJiraPreview(profile,rule(actions),snapshot([issue(components)]),async()=>meta)).issues[0];

test('required components: removing only component is UNAVAILABLE, never a candidate',async()=>{
 const result=await run([{type:'REMOVE_COMPONENT',value:'Managing'}],['Managing'],componentMeta());
 assert.equal(result.state,'UNAVAILABLE');assert.match(result.actions[0].reason,/필수 필드/);
});
test('required components: removing one of two while retaining one stays advisory candidate',async()=>{
 const result=await run([{type:'REMOVE_COMPONENT',value:'Managing'}],['Managing','레벨'],componentMeta());
 assert.equal(result.state,'CANDIDATE');assert.match(result.actions[0].reason,/실제 편집 성공은 보장하지/);
});
test('required components: second sequential removal empties array and is UNAVAILABLE',async()=>{
 const result=await run([{type:'REMOVE_COMPONENT',value:'Managing'},{type:'REMOVE_COMPONENT',value:'레벨'}],['Managing','레벨'],componentMeta());
 assert.equal(result.state,'UNAVAILABLE');assert.deepEqual(result.actions.map(a=>a.state),['CANDIDATE','UNAVAILABLE']);
});
test('missing required evidence stays conservative; no execution authority',async()=>{
 const result=await inspectReadOnlyJiraPreview(profile,rule([{type:'REMOVE_COMPONENT',value:'Managing'}]),snapshot([issue()]),async()=>componentMeta(null));
 assert.equal(result.issues[0].state,'UNKNOWN'); // unknown required policy, never positive candidate
 assert.equal(result.productionWritesEnabled,false);assert.equal(result.canExecute,false);
 assert.equal(result.approvalGranted,false);assert.equal(result.appliedCount,0);
});
test('live-observed DEMO workflow variant: resolution-required Complete remains UNKNOWN',async()=>{
 const meta={editableFieldIds:[],transitions:[
  {id:'21',targetStatus:'수정 필요함',requiredFields:[],fieldsComplete:true},
  {id:'91',targetStatus:'완료',requiredFields:['resolution'],fieldsComplete:true}
 ]};
 const sample={...issue([]),key:'DEMO-8965',status:'수정 필요함',issueType:'버그'};
 const result=await inspectReadOnlyJiraPreview(profile,rule([{type:'TRANSITION_STATUS',value:'완료'}]),snapshot([sample]),async()=>meta);
 assert.equal(result.issues[0].state,'UNKNOWN');assert.match(result.issues[0].actions[0].reason,/resolution/);
});
test('live-observed DEMO field schema and component mapping, still not edit permissions',async()=>{
 // Adapted from live DEMO project / epic create metadata; this does NOT certify editmeta.
 const dateFields=[{fieldId:'customfield_10015',schema:{type:'date'}},{fieldId:'duedate',schema:{type:'date'}}];
 const comps=[{id:'12146',name:'Managing'},{id:'11635',name:'레벨'}];
 assert.deepEqual(dateFields.map(x=>x.fieldId),[profile.startDateField,profile.dueDateField]);
 assert.ok(dateFields.every(x=>x.schema.type==='date'));
 assert.equal(new Set(comps.map(x=>x.id)).size,comps.length);
});
test('H5 Jira adapter remains GET-only for editmeta and transitions',async()=>{
 const calls=[];
 const client=new JiraClient('local@example.test','NO_NETWORK',async(url,opt)=>{
  calls.push({method:opt.method,url});
  return new Response(JSON.stringify(url.endsWith('/editmeta')?{fields:{components:{required:true,operations:['remove'],allowedValues:[{id:'12146',name:'Managing'}],schema:{type:'array'}}}}:
   {transitions:[{id:'91',to:{name:'완료'},fields:{resolution:{required:true,hasDefaultValue:false}}}]}),{status:200,headers:{'content-type':'application/json'}});
 });
 const meta=await client.readComposerIssueMetadata(profile,'DEMO-7813',true);
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.method==='GET'));
 assert.equal(meta.fieldDetails.components.required,true);
 assert.deepEqual(meta.transitions[0].requiredFields,['resolution']);
});
