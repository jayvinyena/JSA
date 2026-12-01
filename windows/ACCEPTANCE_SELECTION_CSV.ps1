# BUILD_MARKER: JSA_LOCAL_G3C16K_H1_V1_5_49_20261116 | Selection CSV read-only Windows precheck
# PowerShell 5.1 / UTF-8 BOM / CRLF. No Jira/network requests; no CSV contents in reports.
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
$stage=Join-Path $dir ('_SELECTION_H1_'+$stamp)
$zipOut=Join-Path $dir ('JSA_SELECTION_CSV_H1_'+$stamp+'.zip')
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$status='FAIL';$errorCode='';$source='UNKNOWN';$partial=$false
$selectedIssues=0;$selectedRows=0;$originalDetail=0;$metaCount=0;$fileKind='UNKNOWN'
# HOTFIX_MARKER: JSA_G3C16K_H2_SELECTION_PICKER_20261116
# HOTFIX_MARKER: JSA_G3C16K_H3_HEADER_DIAGNOSTIC_20261116
# HOTFIX_MARKER: JSA_G3C16K_H4_MINIMUM_SELECTION_ROWS_20261116
# The CSV can be in a non-default browser download folder. Never read Jira or write to Jira.
function Select-SelectionCsvFile([string]$initialDir) {
 $selected=''
 try {
  Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
  $dialog=New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title='JSA Local - select a downloaded selection CSV'
  $dialog.Filter='Selection CSV (JSA_DRYRUN_SELECTION_*.csv)|JSA_DRYRUN_SELECTION_*.csv|CSV files (*.csv)|*.csv'
  $dialog.CheckFileExists=$true
  $dialog.Multiselect=$false
  if(Test-Path -LiteralPath $initialDir -PathType Container){$dialog.InitialDirectory=$initialDir}
  try {
   if($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){$selected=$dialog.FileName}
  } finally {$dialog.Dispose()}
 } catch {
  Write-Host '[CSV] File picker unavailable; use the full-path prompt.' -ForegroundColor Yellow
 }
 if([string]::IsNullOrWhiteSpace($selected)) {
  Write-Host '[CSV] No file chosen in the picker. You can paste the full file path instead.'
  $selected=Read-Host 'Full path to JSA_DRYRUN_SELECTION_*.csv (Enter to cancel)'
 }
 return $selected
}
try {
 if([string]::IsNullOrWhiteSpace($CsvPath)) {
  $downloads=Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads'
  $latest=$null
  if(Test-Path -LiteralPath $downloads -PathType Container) {
   $latest=Get-ChildItem -LiteralPath $downloads -Filter 'JSA_DRYRUN_SELECTION_*.csv' -File -ErrorAction SilentlyContinue |
     Sort-Object LastWriteTime -Descending | Select-Object -First 1
  }
  if($null -ne $latest) {
   Write-Host ('[CSV] Found in default Downloads: '+$latest.Name)
   $choice=Read-Host 'Y: use latest / B: browse another folder / P: paste path / Q: cancel'
   switch -Regex ($choice.Trim()) {
    '^[Yy]$' { $CsvPath=$latest.FullName;break }
    '^[Bb]$' { $CsvPath=Select-SelectionCsvFile $downloads;break }
    '^[Pp]$' { $CsvPath=Read-Host 'Paste the full path of the selected CSV';break }
    default {throw 'CSV_SELECTION_CANCELLED'}
   }
  } else {
   Write-Host '[CSV] No selection CSV in default Downloads. Choose where your browser saved the file.'
   $CsvPath=Select-SelectionCsvFile $downloads
  }
 }
 $CsvPath=([string]$CsvPath).Trim().Trim('"').Trim("'")
 if([string]::IsNullOrWhiteSpace($CsvPath)){throw 'CSV_SELECTION_CANCELLED'}
 if(-not (Test-Path -LiteralPath $CsvPath -PathType Leaf)){throw 'SELECTION_CSV_NOT_FOUND'}
 $file=Get-Item -LiteralPath $CsvPath -ErrorAction Stop
 if($file.Extension.ToLowerInvariant() -ne '.csv' -or $file.Length -lt 40 -or $file.Length -gt 5000000){throw 'CSV_FILE_INVALID'}
 $bytes=[System.IO.File]::ReadAllBytes($file.FullName)
 if($bytes.Length -lt 4 -or $bytes[0] -ne 239 -or $bytes[1] -ne 187 -or $bytes[2] -ne 191){throw 'UTF8_BOM_MISSING'}
 $strict=New-Object System.Text.UTF8Encoding($false,$true)
 $txt=$strict.GetString($bytes,3,$bytes.Length-3)
 if($txt -notmatch "`r`n" -or $txt -match "(?<!`r)`n" -or $txt -match "`r(?!`n)" -or (-not $txt.EndsWith("`r`n"))){throw 'CSV_LINE_ENDING_INVALID'}
 Add-Type -AssemblyName Microsoft.VisualBasic
 $parser=[Microsoft.VisualBasic.FileIO.TextFieldParser]::new($file.FullName,[System.Text.Encoding]::UTF8)
 $parser.TextFieldType=[Microsoft.VisualBasic.FileIO.FieldType]::Delimited
 $parser.SetDelimiters(',')
 $parser.HasFieldsEnclosedInQuotes=$true
 $rows=New-Object 'System.Collections.Generic.List[object]'
 try {
  while(-not $parser.EndOfData) {
   $fields=$parser.ReadFields()
   if($null -eq $fields){continue}
   $rows.Add([string[]]$fields)
   if($rows.Count -gt 400){throw 'CSV_TOO_MANY_ROWS'}
  }
 } finally {$parser.Close();$parser.Dispose()}
 # A standard full-review CSV is not a selected-review CSV. Explain the distinction without logging issue content.
 $firstTag=''
 if($rows.Count -gt 0 -and $rows[0].Length -gt 0){$firstTag=([string]$rows[0][0]).TrimStart([char]0xFEFF)}
 if($firstTag -eq 'JSA LOCAL DRY RUN'){
  $fileKind='FULL_DRY_RUN'
  throw 'FULL_CSV_SELECTED_INSTEAD_OF_SELECTION'
 }
 if($firstTag -eq 'JSA LOCAL REVIEW SELECTION'){$fileKind='SELECTION'}else{$fileKind='OTHER_CSV'}
 if($rows.Count -lt 1 -or $rows[0].Length -ne 2 -or $firstTag -ne 'JSA LOCAL REVIEW SELECTION' -or $rows[0][1] -ne 'READ ONLY / NOT AN EXECUTION APPROVAL'){
  throw 'SELECTION_CSV_HEADER_INVALID'
 }
 $meta=@{};$headerIndex=-1
 for($i=1;$i -lt $rows.Count;$i++) {
  $f=[string[]]$rows[$i]
  if($f.Length -eq 6 -and $f[0] -eq '일감 키' -and $f[5] -eq '판정'){$headerIndex=$i;break}
  if($f.Length -eq 2 -and -not [string]::IsNullOrWhiteSpace($f[0])) {
   if($meta.ContainsKey($f[0])){throw 'CSV_DUPLICATE_METADATA'}
   $meta[$f[0]]=$f[1];$metaCount++
  }
 }
 if($headerIndex -lt 0){throw 'CSV_DETAIL_HEADER_INVALID'}
 if($rows.Count -le ($headerIndex + 1)){throw 'CSV_DETAIL_ROWS_MISSING'}
 foreach($key in @('자료 구분','프로젝트','규칙 이름','원본 자료','기준일','조회 JQL','조회 범위','원본 조회 일감','원본 상세 일감','선택된 검토 일감','선택된 작업 행','검증 완료 일감','실제 Jira 변경','주의')){
  if(-not $meta.ContainsKey($key)){throw 'CSV_METADATA_MISSING'}
 }
 if($meta['자료 구분'] -ne '선택된 상세 일감만 / 원본 전체 결과 아님' -or $meta['실제 Jira 변경'] -ne '0' -or $meta['검증 완료 일감'] -ne '0'){
  throw 'CSV_NOT_REVIEW_ONLY'
 }
 $source=if($meta['원본 자료'] -eq 'Jira GET 읽기 전용'){'JIRA_READ_ONLY'}elseif($meta['원본 자료'] -eq 'DEMO 샘플'){'DEMO'}else{'UNKNOWN'}
 if($source -eq 'UNKNOWN'){throw 'CSV_SOURCE_INVALID'}
 $partial=$meta['조회 범위'] -eq '부분 조회 / 전체 건수 미확정'
 if(-not $partial -and $meta['조회 범위'] -ne '조회 범위 완료'){throw 'CSV_SCOPE_INVALID'}
 foreach($key in @('원본 조회 일감','원본 상세 일감','선택된 검토 일감','선택된 작업 행')){
  if($meta[$key] -notmatch '^[0-9]+$'){throw 'CSV_COUNT_INVALID'}
 }
 $originalCount=[int]$meta['원본 조회 일감']
 $originalDetail=[int]$meta['원본 상세 일감']
 $expectedIssues=[int]$meta['선택된 검토 일감']
 $expectedRows=[int]$meta['선택된 작업 행']
 if($originalDetail -gt 50 -or $expectedIssues -lt 1 -or $expectedIssues -gt $originalDetail -or $expectedRows -lt $expectedIssues -or $expectedRows -gt 250 -or $originalCount -lt $originalDetail){
  throw 'CSV_SELECTION_COUNT_INVALID'
 }
 $keys=New-Object 'System.Collections.Generic.HashSet[string]'
 for($i=$headerIndex+1;$i -lt $rows.Count;$i++) {
  $f=[string[]]$rows[$i]
  if($f.Length -ne 6){throw 'CSV_DETAIL_COLUMN_COUNT_INVALID'}
  if($f[0] -notmatch '^[A-Za-z][A-Za-z0-9_]*-[0-9]+$'){throw 'CSV_ISSUE_KEY_INVALID'}
  foreach($cell in $f){if($cell -match '^[=+@-]'){throw 'CSV_FORMULA_RISK'}}
  if($f[5] -ne '검증 필요' -and $f[5] -ne '변경 없음'){throw 'CSV_JUDGEMENT_INVALID'}
  [void]$keys.Add($f[0]);$selectedRows++
 }
 $selectedIssues=$keys.Count
 if($selectedIssues -ne $expectedIssues -or $selectedRows -ne $expectedRows){throw 'CSV_SELECTION_COUNT_MISMATCH'}
 $status='PASS'
 Write-Host ('[PASS] Selected issues: '+$selectedIssues+' / action rows: '+$selectedRows) -ForegroundColor Green
} catch {
 $raw=[string]$_.Exception.Message
 $errorCode=if($raw -match '^[A-Z][A-Z0-9_]+$'){$raw}else{'CSV_VALIDATION_FAILED'}
 Write-Host ('[CHECK] '+$errorCode+' (no Jira changes)') -ForegroundColor Yellow
 if($errorCode -eq 'FULL_CSV_SELECTED_INSTEAD_OF_SELECTION'){
  Write-Host '[NEXT] You selected the FULL Dry Run CSV. In JSA use "Selected review CSV download" after choosing issues.' -ForegroundColor Yellow
  Write-Host '[NEXT] Then select JSA_DRYRUN_SELECTION_*.csv (not the full CSV).'
 } elseif($errorCode -eq 'SELECTION_CSV_HEADER_INVALID'){
  Write-Host '[NEXT] This file is not an original selected-review CSV, or its header was modified.' -ForegroundColor Yellow
  Write-Host '[NEXT] Download a fresh selection CSV and choose JSA_DRYRUN_SELECTION_*.csv. Do not save it again in Excel before validation.'
 }
} finally {
 $report=[ordered]@{
  buildMarker='JSA_LOCAL_G3C16K_H1_V1_5_49_20261116'
  contract='G3C16K_H1_SELECTED_CSV_PRECHECK_V1';status=$status;errorCode=$errorCode
  originalSource=$source;detectedCsvKind=$fileKind;partialScope=$partial;metadataFields=$metaCount
  originalDetailIssues=$originalDetail;selectedIssues=$selectedIssues;selectedActionRows=$selectedRows
  utf8BomAndCrLfChecked=($status -eq 'PASS');jiraConnectionUsed=$false;productionWritesEnabled=$false
  excelVisualInspection='NOT_PERFORMED';note='Metadata summary only. Raw CSV, Jira issue contents, and credentials are excluded.'
 }
 [System.IO.File]::WriteAllText((Join-Path $stage 'SELECTION_CSV_ACCEPTANCE.json'),($report|ConvertTo-Json -Depth 5),(New-Object System.Text.UTF8Encoding($true)))
 [System.IO.File]::WriteAllText((Join-Path $stage 'README.txt'),"G3-C16K-H1: selected-review CSV compatibility precheck only. Excel visual inspection is a separate manual step. No Jira access or writes.`r`n",[System.Text.Encoding]::UTF8)
 Compress-Archive -LiteralPath @((Join-Path $stage 'SELECTION_CSV_ACCEPTANCE.json'),(Join-Path $stage 'README.txt')) -DestinationPath $zipOut -Force
 Remove-Item -LiteralPath $stage -Force -Recurse -ErrorAction SilentlyContinue
 if(Test-Path -LiteralPath $zipOut -PathType Leaf){
  Write-Host ('[REPORT ZIP] '+$zipOut)
  Write-Host ('[SHA256] '+(Get-FileHash -LiteralPath $zipOut -Algorithm SHA256).Hash)
 }
 Write-Host ('[RESULT] '+$status+'; Windows Excel visual check remains required.')
}
if($status -ne 'PASS'){exit 2}
exit 0
