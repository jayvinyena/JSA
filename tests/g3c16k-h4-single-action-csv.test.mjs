/* HOTFIX_MARKER: JSA_G3C16K_H4_MINIMUM_SELECTION_ROWS_20261116 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../', import.meta.url);
const ps=readFileSync(new URL('windows/ACCEPTANCE_SELECTION_CSV.ps1',root));
const cmd=readFileSync(new URL('ACCEPTANCE_SELECTION_CSV.cmd',root));
const script=ps.toString('utf8');
const csv=readFileSync(new URL('fixtures/G3C16K_H4_SINGLE_ACTION_SYNTHETIC.csv',root));
test('minimum one-action selection CSV is valid and not rejected by a fixed 18-row threshold',()=>{
 assert.deepEqual([...csv.subarray(0,3)],[239,187,191]);
 const text=csv.subarray(3).toString('utf8');
 assert.ok(text.endsWith('\r\n'));
 assert.equal(text.replace(/\r\n/g,'').includes('\n'),false);
 const lines=text.trimEnd().split('\r\n').filter(line=>line.trim().length);
 assert.equal(lines.length,17); // TextFieldParser skips the blank separator row
 assert.ok(lines[0].startsWith('"JSA LOCAL REVIEW SELECTION","READ ONLY / NOT AN EXECUTION APPROVAL"'));
 assert.ok(lines.some(line=>line.startsWith('"선택된 검토 일감","1"')));
 assert.ok(lines.some(line=>line.startsWith('"선택된 작업 행","1"')));
 assert.ok(lines.some(line=>line.startsWith('"일감 키","일감 제목"')));
 assert.match(script,/if\(\$rows\.Count -lt 1 -or \$rows\[0\]\.Length -ne 2/);
 assert.doesNotMatch(script,/\$rows\.Count -lt 18/);
 assert.match(script,/CSV_DETAIL_ROWS_MISSING/);
});
test('Windows command remains ASCII CRLF and PowerShell remains BOM CRLF, no Jira connection',()=>{
 assert.ok([...cmd].every(n=>n<128));
 assert.equal(cmd.toString('ascii').replace(/\r\n/g,'').includes('\n'),false);
 assert.deepEqual([...ps.subarray(0,3)],[239,187,191]);
 assert.equal(script.slice(1).replace(/\r\n/g,'').includes('\n'),false);
 for(const s of ['CSV_NOT_REVIEW_ONLY','CSV_FORMULA_RISK','CSV_SELECTION_COUNT_MISMATCH','FULL_CSV_SELECTED_INSTEAD_OF_SELECTION','productionWritesEnabled=$false'])
  assert.ok(script.includes(s),s);
 assert.doesNotMatch(script,/Invoke-RestMethod|Invoke-WebRequest|editJiraIssue/);
});
