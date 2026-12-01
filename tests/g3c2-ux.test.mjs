/** BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_3_20261105 | Dry Run creation state and button safeguards */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const script=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const style=readFileSync(new URL('../public/app.css',import.meta.url),'utf8');
test('G3-C2 UX: progress and cancel disabled in initial HTML until a run exists',()=>{
 for(const id of ['dry-next','dry-resume-all','dry-cancel']) assert.match(html,new RegExp('<button(?=[^>]*id="'+id+'")(?=[^>]*disabled)[^>]*>'));
 assert.match(html,/<div(?=[^>]*id="dry-create-feedback")(?=[^>]*role="status")(?=[^>]*aria-live="polite")[^>]*>/);
});
test('G3-C2 UX: creation has pending / success / failure feedback and guard by selected run state',()=>{
 for(const status of ["'pending'","'success'","'error'"])assert.ok(script.includes(status));
 assert.match(script,/state\.runCreatePending=true/);
 assert.match(script,/if\(state\.busy\|\|state\.runCreatePending\|\|!current\(\)\)return/);
 assert.match(script,/r\.profileId===state\.selectedId/);
 assert.match(script,/run\.status!==\x27PAUSED\x27/);
 assert.match(script,/created\.id/);
});
test('G3-C2 UX: visual states are distinguishable without any Jira mutation',()=>{
 for(const value of ['pending','success','warning','error'])assert.ok(style.includes(`data-kind="${value}"`));
 assert.match(script,/\/api\/runs\x27,\x27POST\x27/);
 assert.doesNotMatch(script,/\/rest\/api\/3\/issue\//);
});
