/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 | G2 SQLite checkpoints and dry-run safety */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../dist/store.mjs';
import { validateProfile } from '../dist/domain.mjs';
import { advanceDryRun } from '../dist/dry-run.mjs';
const sampleInput={name:'Project A',jiraBaseUrl:'https://demo.atlassian.net',projectKey:'ABC',extraJql:'',
 startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',
 doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold'],
 allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001','RULE-004']};
const issue=(key)=>({key,summary:key,issueType:'Task',status:'Done',parentKey:'',components:[],versions:[],startDate:'2026-11-01',dueDate:'2026-11-05',updated:'2026-11-05'});
function temp(t){const dir=mkdtempSync(join(tmpdir(),'jsa-g2-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}

test('G1 schema migrates, one active run, frozen profile, durable checkpoint, resume after restart, no rule actions',async(t)=>{
 const dir=temp(t);let db=new Store(dir);const profile=db.createProfile(validateProfile(sampleInput));
 const run=db.createDryRun(profile,1000);
 assert.equal(run.status,'PAUSED');assert.equal(run.stage,'SNAPSHOT');
 assert.throws(()=>db.createDryRun(profile,10),/진행 중인 실행/);
 db.claimRun(run.id);db.commitSnapshotPage(run.id,[issue('ABC-1'),issue('ABC-2')],'cursor2',false);
 assert.equal(db.getRun(run.id).status,'RUNNING');db.close();
 db=new Store(dir);assert.equal(db.getRun(run.id).status,'PAUSED');
 assert.equal(db.getRun(run.id).issueCount,2);assert.equal(db.getRun(run.id).nextPageToken,'cursor2');
 db.updateProfile(profile.id,validateProfile({...sampleInput,name:'Changed config',extraJql:'status = Done'}));
 assert.equal(db.getRunProfile(run.id).name,'Project A');
 const queried=[];
 const jira={fetchIssuePage:async(p,token)=>{queried.push([p.name,token]);return {issues:[issue('ABC-3')],nextPageToken:null,isLast:true};}};
 let next=await advanceDryRun(db,jira,run.id);
 assert.deepEqual(queried,[['Project A','cursor2']]);assert.equal(next.stage,'LEDGER');assert.equal(next.issueCount,3);
 next=await advanceDryRun(db,jira,run.id);assert.equal(next.status,'SUCCESS');assert.equal(next.workCount,3);
 const d=db.getRunDetails(run.id);assert.equal(d.works.length,3);assert.equal(d.predictedActionCount,0);
 assert.ok(d.works.every(x=>x.ruleId==='G2-SCOPE'&&x.status==='OBSERVED'&&x.actionType==='READ_ONLY_SCOPE_OBSERVATION'));
 assert.ok(d.issues.every(x=>x.key.startsWith('ABC-')));
 assert.ok(db.getRun(run.id).enabledRules.includes('RULE-004'));
 db.close();
});

test('failed fetch keeps checkpoint; retry resumes; limit marks incomplete snapshot as truncated',async(t)=>{
 const db=new Store(temp(t)), profile=db.createProfile(validateProfile(sampleInput));
 const run=db.createDryRun(profile,2);
 await assert.rejects(()=>advanceDryRun(db,{fetchIssuePage:async()=>{throw Error('offline')}} ,run.id),/offline/);
 assert.equal(db.getRun(run.id).status,'PAUSED');assert.equal(db.getRun(run.id).issueCount,0);
 assert.match(db.getRun(run.id).lastError,/offline/);
 let next=await advanceDryRun(db,{fetchIssuePage:async()=>({issues:[issue('ABC-1'),issue('ABC-2')],nextPageToken:'more',isLast:false})},run.id);
 assert.equal(next.stage,'LEDGER');assert.equal(next.truncated,true);
 next=await advanceDryRun(db,{fetchIssuePage:async()=>{throw Error('should not query again')}} ,run.id);
 assert.equal(next.status,'SUCCESS');assert.equal(next.issueCount,2);assert.equal(next.workCount,2);
 db.close();
});

test('duplicate issue rolls back whole page and leaves same cursor for a safe retry',async(t)=>{
 const db=new Store(temp(t)),profile=db.createProfile(validateProfile(sampleInput));
 const run=db.createDryRun(profile,20);
 await assert.rejects(()=>advanceDryRun(db,{fetchIssuePage:async()=>({issues:[issue('ABC-1'),issue('ABC-1')],nextPageToken:null,isLast:true})},run.id),/중복/);
 const after=db.getRun(run.id);assert.equal(after.status,'PAUSED');assert.equal(after.issueCount,0);
 assert.equal(db.getRunDetails(run.id).issues.length,0);db.close();
});

test('cancelled run cannot resume; successful run releases global active lock',async(t)=>{
 const db=new Store(temp(t)),profile=db.createProfile(validateProfile(sampleInput));
 const run=db.createDryRun(profile,10);assert.equal(db.cancelRun(run.id).status,'CANCELLED');
 await assert.rejects(()=>advanceDryRun(db,{},run.id),/재개할 수 없는 상태/);
 const run2=db.createDryRun(profile,10);
 let release;
 const delayed=new Promise(resolve=>{release=resolve;});
 const pending=advanceDryRun(db,{fetchIssuePage:async()=>{await delayed;return {issues:[issue('ABC-3')],nextPageToken:null,isLast:true};}},run2.id);
 await new Promise(r=>setImmediate(r));
 assert.equal(db.cancelRun(run2.id).cancelRequested,true);
 release();const cancelled=await pending;assert.equal(cancelled.status,'CANCELLED');
 const run3=db.createDryRun(profile,10);assert.equal(run3.status,'PAUSED');db.close();
});
