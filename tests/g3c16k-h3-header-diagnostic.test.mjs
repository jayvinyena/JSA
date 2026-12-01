/** HOTFIX_MARKER: JSA_G3C16K_H3_HEADER_DIAGNOSTIC_20261116 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root = new URL('../',import.meta.url);
const ps = readFileSync(new URL('windows/ACCEPTANCE_SELECTION_CSV.ps1',root));
const cmd = readFileSync(new URL('ACCEPTANCE_SELECTION_CSV.cmd',root));
const script = ps.toString('utf8').slice(1);
test('Selected versus full CSV are explicitly distinguished by their existing exporter headers',()=>{
 const app=readFileSync(new URL('public/app.js',root),'utf8');
 for (const marker of ['JSA LOCAL REVIEW SELECTION','JSA LOCAL DRY RUN']) {
   assert.ok(app.includes(marker),marker);
   assert.ok(script.includes(marker),marker);
 }
 assert.match(script,/FULL_CSV_SELECTED_INSTEAD_OF_SELECTION/);
 assert.match(script,/SELECTION_CSV_HEADER_INVALID/);
 assert.match(script,/detectedCsvKind=\$fileKind/);
 assert.match(script,/Do not save it again in Excel/);
});
test('No raw CSV header or issue values in acceptance report and no Jira/network calls',()=>{
 assert.match(script,/Metadata summary only/);
 assert.doesNotMatch(script,/Invoke-RestMethod|Invoke-WebRequest|editJiraIssue|curl\.exe/);
});
test('Windows launcher remains ASCII CRLF, verifier remains UTF8 BOM CRLF',()=>{
 assert.ok([...cmd].every(v=>v<=127));
 assert.ok(!cmd.toString('ascii').replace(/\r\n/g,'').includes('\n'));
 assert.deepEqual([...ps.subarray(0,3)],[239,187,191]);
 assert.ok(!script.replace(/\r\n/g,'').includes('\n'));
});
