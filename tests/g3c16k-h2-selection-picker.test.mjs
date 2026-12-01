/* HOTFIX_MARKER: JSA_G3C16K_H2_SELECTION_PICKER_20261116 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../', import.meta.url);
const cmd=readFileSync(new URL('ACCEPTANCE_SELECTION_CSV.cmd',root));
const ps=readFileSync(new URL('windows/ACCEPTANCE_SELECTION_CSV.ps1',root));
const script=ps.toString('utf8');
test('CMD stays ASCII CRLF, invokes STA PowerShell file selector',()=>{
 assert.ok(!cmd.some(b=>b>127));
 assert.equal(cmd.toString('ascii').replace(/\r\n/g,'').includes('\n'),false);
 assert.match(cmd.toString('ascii'),/-NoProfile -ExecutionPolicy Bypass -STA -File/);
});
test('PS stays UTF8 BOM CRLF and allows non-default browser download folders',()=>{
 assert.deepEqual([...ps.subarray(0,3)],[239,187,191]);
 assert.equal(script.slice(1).replace(/\r\n/g,'').includes('\n'),false);
 for(const snippet of ['Select-SelectionCsvFile','System.Windows.Forms.OpenFileDialog','Full path to JSA_DRYRUN_SELECTION_*.csv','CSV_SELECTION_CANCELLED','SELECTION_CSV_NOT_FOUND','Read-Host'])
  assert.ok(script.includes(snippet),snippet);
});
test('Existing CSV validation and no-Jira contract unchanged',()=>{
 for(const snippet of ['JSA LOCAL REVIEW SELECTION','CSV_NOT_REVIEW_ONLY','UTF8_BOM_MISSING','CSV_LINE_ENDING_INVALID','CSV_SELECTION_COUNT_MISMATCH','CSV_FORMULA_RISK','productionWritesEnabled=$false'])
  assert.ok(script.includes(snippet),snippet);
 assert.doesNotMatch(script,/Invoke-RestMethod|Invoke-WebRequest|editJiraIssue|\bInvoke-Sqlcmd\b/);
});
