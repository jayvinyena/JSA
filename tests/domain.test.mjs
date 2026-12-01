/** BUILD_MARKER: JSA_LOCAL_G3_V1_3_0_20261105 */
import test from 'node:test';import assert from 'node:assert/strict';
import {validateProfile,buildScopedJql} from '../dist/domain.mjs';
import {RULE_CATALOG} from '../dist/rule-catalog.mjs';
const base={name:'Test project',projectKey:'DEMO',jiraBaseUrl:'https://example.atlassian.net',extraJql:'statusCategory != Done',startDateField:'customfield_10015',dueDateField:'duedate',milestoneField:'fixVersions',targetMilestone:'M4',doneStatuses:['Done','완료'],progressStatuses:['In Progress'],excludedStatuses:['Hold'],allowedEditorEmails:['sample.user@example.org'],allowedEditorDisplayNames:['Automation for Jira'],enabledRules:['RULE-001','RULE-004']};
test('G1 scoped JQL always limits project',()=>assert.equal(buildScopedJql(validateProfile(base)),'project = "DEMO" AND (statusCategory != Done) ORDER BY key ASC'));
test('G1 rejects non-Jira URLs',()=>{for (const url of ['http://example.atlassian.net','https://localhost','https://evil.atlassian.net.attacker.org','https://example.atlassian.net:444','https://example.atlassian.net/redirect'])assert.throws(()=>validateProfile({...base,jiraBaseUrl:url}));});
test('G1 rejects JQL ORDER BY and unknown rule',()=>{assert.throws(()=>validateProfile({...base,extraJql:'ORDER BY updated DESC'}));assert.throws(()=>validateProfile({...base,enabledRules:['RULE-999']}));});
test('G0 baseline six rules and disabled RULE-005',()=>{assert.deepEqual(RULE_CATALOG.map(r=>r.id),['RULE-001','RULE-006','RULE-002','RULE-003','RULE-005','RULE-004']);assert.equal(RULE_CATALOG.find(r=>r.id==='RULE-005').defaultEnabled,false);});
test('G1 rejects attempts to break out of the mandatory project JQL scope',()=>{for(const frag of [') OR project = OTHER','status = Done) OR project = OTHER','status = \"Done'])assert.throws(()=>validateProfile({...base,extraJql:frag}));});
