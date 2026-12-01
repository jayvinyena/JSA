/** BUILD_MARKER: JSA_LOCAL_G3C16G_H7_V1_5_41_20261111 | DEMO sanitized acceptance evidence */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveIssueCapabilities} from '../dist/action-capabilities.mjs';
import {inspectReadOnlyJiraPreview} from '../dist/preview-issue-advisory.mjs';
import {validateComposedRule} from '../dist/composed-rules.mjs';
import {buildIssueAcceptanceEvidence} from '../dist/issue-acceptance.mjs';
const evidence=JSON.parse(readFileSync(new URL('./fixtures/g3c16g-h7-cnw-readonly.json',import.meta.url),'utf8'));
const profile={id:'aaaaaaaa-1111-4222-8333-444444444444',sourceMode:'JIRA',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions'};
const meta=item=>({editableFieldIds:Object.keys(item.fields).filter(k=>item.fields[k].present),fieldDetails:Object.fromEntries(Object.entries(item.fields).map(([k,f])=>[k,{operations:f.ops,required:f.required,schemaType:f.schema,allowedValues:null}])),transitions:item.transitions.map((t,i)=>({...t,id:String(i+1)}))});
const issue=key=>({key,summary:'테스트',status:'진행 중',issueType:'Task',priority:'Normal',assignee:'',startDate:'2026-11-01',dueDate:'2026-11-11',labels:[],components:[],versions:[],parentKey:''});
const rule=target=>validateComposedRule({profileId:profile.id,name:'Workflow acceptance',trigger:'MANUAL',match:'ALL',conditions:[],actions:[{type:'TRANSITION_STATUS',value:target}]});
async function preview(key,target,m) {return inspectReadOnlyJiraPreview(profile,rule(target),{issues:[issue(key)],scopeJql:'project = DEMO',partial:false,received:1,limit:250,pageCount:1},async()=>m);}
test('imported Windows acceptance: complete read-only coverage, no production write',()=>{
 assert.equal(evidence.status,'READY_READ_ONLY');assert.equal(evidence.checkedCount,2);assert.equal(evidence.failedCount,0);assert.equal(evidence.productionWritesEnabled,false);assert.equal(evidence.appliedCount,0);
 for(const e of evidence.issues){assert.equal(Object.keys(e.fields).length,7);assert.equal(e.incompleteMetadataItems,0);assert.deepEqual(e.fields.components.ops,['add','set','remove']);assert.equal(e.fields.components.required,true);assert.equal(e.fields.components.allowedCount,26);assert.equal(e.fields.customfield_10015.schema,'date');assert.equal(e.fields.duedate.schema,'date');}
});
test('DEMO-7813 transitions without public required fields remain candidate, advisory only',async()=>{
 const e=evidence.issues.find(i=>i.issueKey==='DEMO-7813');const m=meta(e);
 assert.equal(m.transitions.length,4);
 const result=await preview(e.issueKey,'완료',m);
 assert.equal(result.issues[0].actions[0].state,'CANDIDATE');
 assert.equal(result.canExecute,false);assert.equal(result.approvalGranted,false);assert.equal(result.productionWritesEnabled,false);assert.equal(result.appliedCount,0);
 const cap=resolveIssueCapabilities(profile,e.issueKey,m);assert.ok(cap.transitions.every(t=>t.state==='CANDIDATE'));
 const a=buildIssueAcceptanceEvidence(profile,e.issueKey,m);assert.equal(a.completeness.presentFields,7);
});
test('DEMO-8965 resolution remains unknown and missing completeness also unknown',async()=>{
 const e=evidence.issues.find(i=>i.issueKey==='DEMO-8965');const m=meta(e);
 assert.equal(m.transitions.find(t=>t.targetStatus==='완료').requiredFields[0],'resolution');
 const result=await preview(e.issueKey,'완료',m);assert.equal(result.issues[0].actions[0].state,'UNKNOWN');
 const incomplete={...m,transitions:[{id:'91',targetStatus:'완료',requiredFields:[],fieldsComplete:undefined}]};
 const uncertain=await preview(e.issueKey,'완료',incomplete);
 assert.equal(uncertain.issues[0].actions[0].state,'UNKNOWN');assert.match(uncertain.issues[0].actions[0].reason,/메타데이터/);
 const cap=resolveIssueCapabilities(profile,e.issueKey,incomplete);
 assert.equal(cap.transitions[0].state,'UNKNOWN');
});
