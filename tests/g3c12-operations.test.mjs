/** BUILD_MARKER: JSA_LOCAL_G3C12_V1_5_16_20261109 | Workday schedule and Slack notification safety */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../dist/store.mjs';
import {validateProfile} from '../dist/domain.mjs';
import {OperationsService,DEFAULT_OPERATIONS,seoulClock,dueWorkdaySchedule,validateSlackWebhook,validateOperationSettings,slackRunText} from '../dist/operations.mjs';
const weekdayDate=new Date('2026-11-09T23:30:00+09:00'); // Monday Seoul
const weekendDate=new Date('2026-11-07T08:30:00+09:00');
function profile(){return validateProfile({sourceMode:'JIRA',name:'Operations Test',jiraBaseUrl:'https://example.atlassian.net',projectKey:'ABC',extraJql:'',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'',scopeToMilestone:false,doneStatuses:['Done'],progressStatuses:['In Progress'],excludedStatuses:['Hold'],allowedEditorEmails:[],allowedEditorDisplayNames:[],enabledRules:['RULE-001']});}
function fixture(fn){const dir=mkdtempSync(join(tmpdir(),'g3c12-ops-'));const db=new Store(dir);const secrets=new Map();const vault={has:id=>secrets.has(id),save:async(id,v)=>{secrets.set(id,v);},load:async id=>secrets.get(id),remove:async id=>{secrets.delete(id);}};const p=db.createProfile(profile());const badAccounts={clientFor:async()=>{throw new Error('No production credentials in tests');}};let calls=0;const ops=new OperationsService(db,vault,badAccounts,{},async(url,init)=>{calls++;assert.match(url,/^https:\/\/hooks\.slack\.com\/services\//);assert.equal(init.method,'POST');assert.match(JSON.parse(init.body).text,/JSA Local/);return new Response('ok',{status:200});});return Promise.resolve(fn({db,p,ops,dir,secrets,getCalls:()=>calls})).finally(()=>{ops.stop();db.close();rmSync(dir,{recursive:true,force:true});});}
test('Seoul clock and schedule works Monday 08:30, not weekend and not twice a day',()=>{
 const mon=new Date('2026-11-09T08:30:23+09:00');const c=seoulClock(mon);assert.deepEqual({d:c.date,w:c.weekday,h:c.hour,m:c.minute},{d:'2026-11-09',w:'Mon',h:8,m:30});
 const s={...DEFAULT_OPERATIONS,enabled:true,profileId:'valid'};
 assert.equal(dueWorkdaySchedule(s,'',mon),true);assert.equal(dueWorkdaySchedule(s,c.date,mon),false);
 assert.equal(dueWorkdaySchedule(s,'',weekendDate),false);assert.equal(dueWorkdaySchedule({...s,enabled:false},'',mon),false);
 assert.equal(dueWorkdaySchedule(s,'',new Date('2026-11-09T08:31:00+09:00')),false);
});
test('settings reject empty selected Jira profile, invalid time and issue limit',()=>fixture(({p})=>{
 const valid={...DEFAULT_OPERATIONS,profileId:p.id,enabled:true};
 assert.equal(validateOperationSettings(valid,[p]).profileId,p.id);
 assert.throws(()=>validateOperationSettings({...valid,profileId:'none'},[p]),/Jira 프로젝트/);
 assert.throws(()=>validateOperationSettings({...valid,hour:24},[p]),/예약 시간/);
 assert.throws(()=>validateOperationSettings({...valid,issueLimit:3001},[p]),/상한/);
}));
test('Slack allowlist rejects SSRF, credentials and query',()=>{
 assert.match(validateSlackWebhook('https://hooks.slack.com/services/AAA/BBB/CCCCCCCCCCCC'),/hooks\.slack\.com/);
 for(const url of ['https://evil.com/services/AAA/BBB/CCCCCCCCCCCC','http://hooks.slack.com/services/AAA/BBB/CCCCCCCCCCCC','https://hooks.slack.com.evil.com/services/AAA/BBB/CCCCCCCCCCCC','https://hooks.slack.com@evil.com/services/AAA/BBB/CCCCCCCCCCCC','https://hooks.slack.com/services/AAA/BBB/CCCCCCCCCCCC?token=x'])assert.throws(()=>validateSlackWebhook(url));
});
test('settings stored in SQLite, no webhook plaintext, no secret on GET',()=>fixture(async({db,p,ops,dir,secrets})=>{
 const secret='https://hooks.slack.com/services/T000/B000/ABCDEFGHIJKLMNOPQRSTUVWXYZ';
 const state=await ops.save({...DEFAULT_OPERATIONS,profileId:p.id,slackEnabled:true,notifyManual:true,webhook:secret});
 assert.equal(state.slackConfigured,true);assert.equal(state.settings.slackEnabled,true);assert.equal('webhook' in state,false);
 assert.equal(readFileSync(db.dbFile).includes(Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')),false);
 assert.equal(secrets.size,1);assert.equal((await ops.testSlack()).ok,true);
}));
test('Slack cannot enable without webhook or delete enabled webhook',()=>fixture(async({p,ops})=>{
 await assert.rejects(()=>ops.save({...DEFAULT_OPERATIONS,profileId:p.id,slackEnabled:true}),/Webhook/);
 const secret='https://hooks.slack.com/services/T000/B000/ABCDEFGHIJKLMNOPQRSTUVWXYZ';
 await ops.save({...DEFAULT_OPERATIONS,profileId:p.id,slackEnabled:true,webhook:secret});
 await assert.rejects(()=>ops.save({...DEFAULT_OPERATIONS,profileId:p.id,slackEnabled:true,clearWebhook:true}),/끄고/);
 assert.equal(ops.getPublic().slackConfigured,true);
}));
test('Slack explicit test sends only on button call, settings are opt-in by default',()=>fixture(async({p,ops,getCalls})=>{
 assert.equal(ops.getPublic().settings.enabled,false);assert.equal(getCalls(),0);
 await ops.save({...DEFAULT_OPERATIONS,profileId:p.id,webhook:'https://hooks.slack.com/services/T000/B000/ABCDEFGHIJKLMNOPQRSTUVWXYZ'});
 assert.equal(getCalls(),0);await ops.testSlack();assert.equal(getCalls(),1);
}));
test('scheduled attempt with missing account is consumed once, no repeated Jira calls',()=>fixture(async({db,p,ops})=>{
 await ops.save({...DEFAULT_OPERATIONS,enabled:true,profileId:p.id,issueLimit:1000});
 await ops.tick(new Date('2026-11-09T08:30:00+09:00'));
 assert.equal(ops.getStatus().lastSlot,'2026-11-09');assert.equal(ops.getStatus().lastStatus,'BLOCKED');
 await ops.tick(new Date('2026-11-09T08:30:35+09:00'));
 assert.equal(ops.getStatus().lastStatus,'BLOCKED');assert.equal(db.listRuns().length,0);
}));
test('manual Slack uses read-only summary and does not send when opt-out',()=>fixture(async({p,ops,getCalls})=>{
 const run={id:'run-1',projectKey:'ABC',status:'SUCCESS',stage:'COMPLETE',issueCount:100,proposedCount:3,skippedCount:97};
 assert.match(slackRunText(run,'MANUAL'),/READ_ONLY/);
 await ops.notifyManual(run);assert.equal(getCalls(),0);
 await ops.save({...DEFAULT_OPERATIONS,profileId:p.id,slackEnabled:true,notifyManual:true,webhook:'https://hooks.slack.com/services/T000/B000/ABCDEFGHIJKLMNOPQRSTUVWXYZ'});
 await ops.notifyManual(run);await ops.notifyManual(run);assert.equal(getCalls(),1);
}));
test('reopen retains disabled schedule and webhook metadata without exposing secret',()=>fixture(async({db,p,ops})=>{
 await ops.save({...DEFAULT_OPERATIONS,enabled:false,profileId:p.id,hour:21,minute:45});
 const loaded=ops.getPublic();assert.equal(loaded.settings.hour,21);assert.equal(loaded.settings.minute,45);assert.equal(loaded.mode,'READ_ONLY');assert.equal('webhookRef' in loaded,false);
}));
test('scheduled baseline stores Seoul calendar date without changing legacy manual contract',()=>fixture(async({db,p})=>{
 const r=db.createDryRun(p,100,undefined,{rules:['RULE-001'],filters:{},scopeNote:'scheduled'},'2026-11-09');
 assert.equal(r.referenceDate,'2026-11-09');
 assert.equal(r.runKind,'BASE_RULE_EVAL');
 assert.equal(r.status,'PAUSED');
}));
