/** BUILD_MARKER: JSA_LOCAL_G3C16G_H4_V1_5_38_20261111 | read-only metadata accuracy, fail-closed */
import test from 'node:test';
import assert from 'node:assert/strict';
import {JiraClient} from '../dist/jira.mjs';
import {validateComposedRule} from '../dist/composed-rules.mjs';
import {inspectReadOnlyJiraPreview} from '../dist/preview-issue-advisory.mjs';
import {resolveIssueCapabilities} from '../dist/action-capabilities.mjs';

const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersion'};
const rule=actions=>validateComposedRule({profileId:profile.id,name:'H4 read-only test',trigger:'MANUAL',match:'ALL',conditions:[],actions});
const issue=(patch={})=>({key:'DEMO-123',summary:'Original',status:'Open',issueType:'Task',priority:'Normal',assignee:'',startDate:'2026-11-01',dueDate:'2026-11-11',labels:['old'],components:['Legacy'],versions:[],parentKey:'',...patch});
const snapshot={scopeJql:'project = DEMO',partial:false,received:1,limit:250,pageCount:1};
const field=(operations=['set'],allowedValues=null,required=false,schemaType=null)=>({operations,allowedValues,required,schemaType});
const meta=(details,transitions=[])=>({editableFieldIds:Object.keys(details),fieldDetails:details,transitions});
const run=async(actions,metadata,item=issue())=>(await inspectReadOnlyJiraPreview(profile,rule(actions),{...snapshot,issues:[item]},async()=>metadata)).issues[0];

// The supplied Jira fixture is deliberately never written back to Jira.
test('editmeta allowedValues: exact unique component name and ID is a candidate, not approval',async()=>{
 const details={components:field(['set','add'],[{id:'101',name:'Art'},{id:'102',name:'UI'}])};
 const r=await run([{type:'ADD_COMPONENT',value:'Art'}],meta(details));
 assert.equal(r.state,'CANDIDATE');assert.match(r.actions[0].reason,/이름과 ID/);
});
test('component name absent, duplicate, missing ID or unavailable values never become a positive candidate',async()=>{
 const action=[{type:'ADD_COMPONENT',value:'Art'}];
 const absent=await run(action,meta({components:field(['add'],[{id:'102',name:'UI'}])}));
 assert.equal(absent.state,'UNAVAILABLE');
 const duplicate=await run(action,meta({components:field(['add'],[{id:'101',name:'Art'},{id:'102',name:'Art'}])}));
 assert.equal(duplicate.state,'UNKNOWN');
 const noId=await run(action,meta({components:field(['add'],[{id:'',name:'Art'}])}));
 assert.equal(noId.state,'UNKNOWN');
 const noValues=await run(action,meta({components:field(['add'],null)}));
 assert.equal(noValues.state,'UNKNOWN');
 const wrongCase=await run(action,meta({components:field(['add'],[{id:'101',name:'art'}])}));
 assert.equal(wrongCase.state,'UNAVAILABLE');
});
test('component removal is not auto-approved when only a set operation is available',async()=>{
 const action=[{type:'REMOVE_COMPONENT',value:'Legacy'}];
 const allowed=[{id:'101',name:'Legacy'}];
 const fallback=await run(action,meta({components:field(['set'],allowed)}));
 assert.equal(fallback.state,'UNKNOWN');
 const supported=await run(action,meta({components:field(['remove'],allowed)}));
 assert.equal(supported.state,'CANDIDATE');
});
test('required clear / missing operation list / incompatible operation fail closed',async()=>{
 const clear=[{type:'CLEAR_FIELD',field:'assignee'}];
 const required=await run(clear,meta({assignee:field(['set'],null,true,'user')}),issue({assignee:'owner'}));
 assert.equal(required.state,'UNAVAILABLE');
 const missing=await run([{type:'SET_FIELD',field:'summary',value:'new'}],meta({summary:field(null,null,false,'string')}));
 assert.equal(missing.state,'UNKNOWN');
 const wrongOp=await run([{type:'SET_FIELD',field:'summary',value:'new'}],meta({summary:field(['add'],null,false,'string')}));
 assert.equal(wrongOp.state,'UNAVAILABLE');
});
test('configured date field must expose date schema, never silently accept datetime/text',async()=>{
 const action=[{type:'SHIFT_DATE',field:'dueDate',offsetDays:2}];
 const invalid=await run(action,meta({duedate:field(['set'],null,false,'string')}));
 assert.equal(invalid.state,'UNAVAILABLE');
 const unknown=await run(action,meta({duedate:field(['set'],null,false,null)}));
 assert.equal(unknown.state,'UNKNOWN');
 const valid=await run(action,meta({duedate:field(['set'],null,false,'date')}));
 assert.equal(valid.state,'CANDIDATE');
});
test('workflow transitions missing fields, required with default or mandatory without default all require review',async()=>{
 const action=[{type:'TRANSITION_STATUS',value:'Done'}];
 const missing=await run(action,meta({},[{id:'1',targetStatus:'Done',requiredFields:[],fieldsComplete:false}]));
 assert.equal(missing.state,'UNKNOWN');assert.match(missing.actions[0].reason,/누락/);
 const defaulted=await run(action,meta({},[{id:'1',targetStatus:'Done',requiredFields:[],defaultedRequiredFields:['resolution'],fieldsComplete:true}]));
 assert.equal(defaulted.state,'UNKNOWN');assert.match(defaulted.actions[0].reason,/resolution/);
 const required=await run(action,meta({},[{id:'1',targetStatus:'Done',requiredFields:['resolution'],fieldsComplete:true}]));
 assert.equal(required.state,'UNKNOWN');
 const clean=await run(action,meta({},[{id:'1',targetStatus:'Done',requiredFields:[],fieldsComplete:true}]));
 assert.equal(clean.state,'CANDIDATE');assert.match(clean.actions[0].reason,/validator/);
 const unrelated=await run(action,meta({},[{id:'1',targetStatus:'Review',requiredFields:[],fieldsComplete:true}]));
 assert.equal(unrelated.state,'UNAVAILABLE');
});
test('Jira GET adapter preserves operations, component allowed IDs and transition metadata without additional requests',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,method:options.method});
  const body=url.endsWith('/editmeta')?{fields:{
   summary:{operations:['set'],required:true,schema:{type:'string'}},
   components:{operations:['add','remove','set'],allowedValues:[{id:'9001',name:'Art'},{id:'9002',name:'UI'}],schema:{type:'array'}},
   duedate:{operations:['set'],schema:{type:'date'}},
   customfield_10015:{operations:['set'],schema:{type:'datetime'}}
  }}:{transitions:[
   {id:'11',to:{name:'Done'}}, // expand incomplete => UNKNOWN
   {id:'12',to:{name:'Review'},fields:{resolution:{required:true,hasDefaultValue:true}}},
   {id:'13',to:{name:'Blocked'},isAvailable:false,fields:{}}
  ]};
  return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
 };
 const client=new JiraClient('test@example.test','FAKE-READ-ONLY',fetcher);
 const data=await client.readComposerIssueMetadata(profile,'DEMO-123',true);
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.method==='GET'));
 assert.deepEqual(calls.map(x=>new URL(x.url).pathname),['/rest/api/3/issue/DEMO-123/editmeta','/rest/api/3/issue/DEMO-123/transitions']);
 assert.deepEqual(data.fieldDetails.components.allowedValues,[{id:'9001',name:'Art'},{id:'9002',name:'UI'}]);
 assert.deepEqual(data.fieldDetails.components.operations,['add','remove','set']);
 assert.equal(data.fieldDetails.summary.required,true);
 assert.equal(data.fieldDetails.duedate.schemaType,'date');
 assert.equal(data.transitions.length,2);
 assert.equal(data.transitions[0].fieldsComplete,false);
 assert.deepEqual(data.transitions[1].defaultedRequiredFields,['resolution']);
 const manual=resolveIssueCapabilities(profile,'DEMO-123',data);
 assert.equal(manual.transitions[0].state,'UNKNOWN');assert.equal(manual.transitions[1].state,'UNKNOWN');
 assert.equal(manual.productionWritesEnabled,false);
});
test('combined actions keep conservative aggregate and never produce execution authority',async()=>{
 const result=await inspectReadOnlyJiraPreview(profile,rule([
  {type:'ADD_COMPONENT',value:'Art'},{type:'SET_FIELD',field:'summary',value:'new'}
 ]),{...snapshot,issues:[issue()]},async()=>meta({
   components:field(['add'],[{id:'101',name:'Art'}]),summary:field(null,null,false,'string')
 }));
 assert.equal(result.issues[0].state,'UNKNOWN');assert.deepEqual(result.issues[0].actions.map(a=>a.state),['CANDIDATE','UNKNOWN']);
 assert.equal(result.approvalGranted,false);assert.equal(result.canExecute,false);
 assert.equal(result.productionWritesEnabled,false);assert.equal(result.appliedCount,0);
});
