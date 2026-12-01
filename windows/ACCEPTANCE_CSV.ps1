# BUILD_MARKER: JSA_LOCAL_G3C16I_H1_V1_5_45_20261111 | read-only CSV Excel precheck
# PowerShell 5.1 compatible; no Jira connections, no credentials, and no raw CSV in evidence.
param([string]$CsvPath='')
$ErrorActionPreference='Stop'
chcp 65001 > $null
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$root=Split-Path -Parent $PSScriptRoot
$dir=Join-Path $root 'reports'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$stamp=Get-Date -Format 'yyyyMMdd_HHmmss'
$zipOut=Join-Path $dir ('JSA_CSV_EXCEL_H1_'+$stamp+'.zip')
$stage=Join-Path $dir ('_CSV_H1_'+$stamp)
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$state='FAIL';$errorCode='';$metaCount=0;$detailIssueCount=0;$detailRowCount=0;$partial=$false;$source='UNKNOWN'
try {
 if([string]::IsNullOrWhiteSpace($CsvPath)) {
   $downloads=Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads'
   $latest=Get-ChildItem -LiteralPath $downloads -Filter 'JSA_DRYRUN_*.csv' -File -ErrorAction Stop | Sort-Object LastWriteTime -Descending | Select-Object -First 1
   if($null -eq $latest) {throw 'CSV_NOT_FOUND'}
   $CsvPath=$latest.FullName
   Write-Host ('[CSV] Candidate: '+$latest.Name)
   $choice=Read-Host 'Use latest CSV from Downloads? (Y/N)'
   if($choice -notmatch '^[Yy]$') {throw 'CANCELLED'}
 }
 $file=Get-Item -LiteralPath $CsvPath -ErrorAction Stop
 if($file.Extension -ne '.csv' -or $file.Length -lt 20 -or $file.Length -gt 5000000) {throw 'CSV_FILE_INVALID'}
 $bytes=[System.IO.File]::ReadAllBytes($file.FullName)
 if($bytes.Length -lt 4 -or $bytes[0] -ne 239 -or $bytes[1] -ne 187 -or $bytes[2] -ne 191) {throw 'UTF8_BOM_MISSING'}
 $strict=New-Object System.Text.UTF8Encoding($false,$true)
 $txt=$strict.GetString($bytes,3,$bytes.Length-3)
 if($txt -notmatch "`r`n" -or $txt -match "(?<!`r)`n" -or $txt -match "`r(?!`n)" -or (-not $txt.EndsWith("`r`n"))) {throw 'CSV_LINE_ENDING_INVALID'}
 Add-Type -AssemblyName Microsoft.VisualBasic
 $parser=[Microsoft.VisualBasic.FileIO.TextFieldParser]::new($file.FullName,[System.Text.Encoding]::UTF8)
 $parser.TextFieldType=[Microsoft.VisualBasic.FileIO.FieldType]::Delimited
 $parser.SetDelimiters(',')
 $parser.HasFieldsEnclosedInQuotes=$true
 $rows=New-Object 'System.Collections.Generic.List[object]'
 try {
   while(-not $parser.EndOfData) {
     $fields=$parser.ReadFields()
     if($null -eq $fields) {continue}
     $rows.Add([string[]]$fields)
     if($rows.Count -gt 400) {throw 'CSV_TOO_MANY_ROWS'}
   }
 } finally { $parser.Close();$parser.Dispose() }
 if($rows.Count -lt 17 -or $rows[0][0] -ne 'JSA LOCAL DRY RUN') {throw 'CSV_HEADER_INVALID'}
 $meta=@{};$headerIndex=-1
 for($i=1;$i -lt $rows.Count;$i++) {
   $fields=[string[]]$rows[$i]
   if($fields.Length -eq 6 -and $fields[0] -eq '일감 키' -and $fields[5] -eq '판정') {$headerIndex=$i;break}
   if($fields.Length -ge 2 -and $fields[0] -ne '') {$meta[$fields[0]]=$fields[1];$metaCount++}
 }
 if($headerIndex -lt 0) {throw 'CSV_DETAIL_HEADER_INVALID'}
 foreach($key in @('프로젝트','규칙 이름','자료 구분','기준일','조회 범위','조회 일감','조건 일치','변경 예상','현재값 변경 없음','상세 일감','상세 생략 일감','검증 완료 일감','실제 Jira 변경')) {
   if(-not $meta.ContainsKey($key)) {throw 'CSV_METADATA_MISSING'}
 }
 if($meta['실제 Jira 변경'] -ne '0' -or $meta['검증 완료 일감'] -ne '0') {throw 'CSV_UNSAFE_EXECUTION_CLAIM'}
 $partial=($meta['조회 범위'] -like '부분 조회*')
 if($partial -and ($meta['조건 일치'] -notmatch ' 이상$' -or $meta['변경 예상'] -notmatch ' 이상$')) {throw 'CSV_PARTIAL_SCOPE_MISLABELED'}
 $source=if($meta['자료 구분'] -eq 'Jira GET 읽기 전용') {'JIRA_READ_ONLY'} elseif($meta['자료 구분'] -eq 'DEMO 샘플') {'DEMO'} else {'UNKNOWN'}
 if($source -eq 'UNKNOWN') {throw 'CSV_SOURCE_INVALID'}
 $issueKeys=New-Object 'System.Collections.Generic.HashSet[string]'
 for($i=$headerIndex+1;$i -lt $rows.Count;$i++) {
   $fields=[string[]]$rows[$i]
   if($fields.Length -ne 6) {throw 'CSV_DETAIL_COLUMN_COUNT_INVALID'}
   if($fields[0] -notmatch '^[A-Za-z][A-Za-z0-9_]*-[0-9]+$') {throw 'CSV_ISSUE_KEY_INVALID'}
   foreach($cell in $fields) {if($cell -match '^[=+@-]') {throw 'CSV_FORMULA_RISK'}}
   [void]$issueKeys.Add($fields[0]);$detailRowCount++
 }
 $detailIssueCount=$issueKeys.Count
 if($meta['상세 일감'] -notmatch '^[0-9]+$' -or [int]$meta['상세 일감'] -ne $detailIssueCount -or $detailIssueCount -gt 50) {throw 'CSV_DETAIL_COUNT_MISMATCH'}
 if($meta.ContainsKey('상세 작업 행') -and [int]$meta['상세 작업 행'] -ne $detailRowCount) {throw 'CSV_ACTION_ROW_MISMATCH'}
 $state='PASS'
 Write-Host ('[PASS] UTF-8 BOM, CRLF, CSV quote/columns, formula safety, '+$detailIssueCount+' detailed issues') -ForegroundColor Green
} catch {
 $raw=[string]$_.Exception.Message
 $errorCode=if($raw -match '^[A-Z][A-Z_]+$') {$raw} else {'CSV_VALIDATION_FAILED'}
 Write-Host ('[CHECK] '+$errorCode+' (review CSV/encoding or choose the right file)') -ForegroundColor Yellow
} finally {
 $report=[ordered]@{
   buildMarker='JSA_LOCAL_G3C16I_H1_V1_5_45_20261111'
   contract='G3C16I_H1_CSV_EXCEL_PRECHECK_V1';status=$state;errorCode=$errorCode
   source=$source;partialScope=$partial;metadataFields=$metaCount
   detailIssues=$detailIssueCount;detailActionRows=$detailRowCount
   utf8BomAndCrLfChecked=($state -eq 'PASS');jiraConnectionUsed=$false;productionWritesEnabled=$false
   excelVisualInspection='NOT_PERFORMED';note='원본 CSV, 일감 제목, 사용자 정보, Jira 인증정보를 보관하지 않습니다.'
 }
 $json=$report|ConvertTo-Json -Depth 5
 [System.IO.File]::WriteAllText((Join-Path $stage 'CSV_ACCEPTANCE.json'),$json,(New-Object System.Text.UTF8Encoding($true)))
 [System.IO.File]::WriteAllText((Join-Path $stage 'README.txt'),"G3-C16I-H1 CSV encoding and schema precheck only. Open CSV in Windows Excel and verify Korean characters, six columns, literal formula text, and partial scope warning. No Jira writes.`r`n",[System.Text.Encoding]::UTF8)
 Compress-Archive -LiteralPath @((Join-Path $stage 'CSV_ACCEPTANCE.json'),(Join-Path $stage 'README.txt')) -DestinationPath $zipOut -Force
 Remove-Item -LiteralPath $stage -Force -Recurse -ErrorAction SilentlyContinue
 if(Test-Path -LiteralPath $zipOut -PathType Leaf){Write-Host ('[ZIP] '+$zipOut); Write-Host ('[SHA256] '+(Get-FileHash -LiteralPath $zipOut -Algorithm SHA256).Hash)}
 Write-Host ('[RESULT] '+$state+'; Excel visual check is still required.')
}
if($state -ne 'PASS'){exit 2}
exit 0
