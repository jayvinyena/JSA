# BUILD_MARKER: JSA_LOCAL_G3C20E_V1_5_81_20261201 | Offline Windows acceptance precheck, READ-ONLY
# Windows PowerShell 5.1 compatible. Do not read/send credentials, change data, start runs, or trigger Jira writes.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$expected = 'JSA_LOCAL_G3C20E_V1_5_81_20261201'
$script:checks = 0
$script:report = New-Object 'System.Collections.Generic.List[string]'
function Check-Jsa([string]$name,[bool]$passed) {
  if (-not $passed) { throw ('G3C20E_PRECHECK_FAILED: ' + $name) }
  $script:checks++
  $line = '[PASS] ' + $name
  Write-Host $line -ForegroundColor Green
  [void]$script:report.Add($line)
}
try {
  & chcp 65001 > $null
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [Console]::InputEncoding = $utf8
  [Console]::OutputEncoding = $utf8
  $OutputEncoding = $utf8
  Write-Host ('JSA Local G3-C20-E | ' + $expected)
  Check-Jsa 'package_directory' (Test-Path -LiteralPath $root -PathType Container)
  foreach($rel in @('START_HERE.cmd','RUN_LOCAL.cmd','VERIFY_PACKAGE.ps1','public\index.html','public\app.css','public\app.js','dist\domain.mjs','dist\server.mjs','windows\RUN_JSA_LOCAL.ps1')) {
    Check-Jsa ('required_' + $rel) (Test-Path -LiteralPath (Join-Path $root $rel) -PathType Leaf)
  }
  & (Join-Path $root 'VERIFY_PACKAGE.ps1')
  if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw 'SHA256_VERIFY_FAILED' }
  Check-Jsa 'manifest_integrity' $true
  $html = [IO.File]::ReadAllText((Join-Path $root 'public\index.html'),[Text.Encoding]::UTF8)
  $css = [IO.File]::ReadAllText((Join-Path $root 'public\app.css'),[Text.Encoding]::UTF8)
  $domain = [IO.File]::ReadAllText((Join-Path $root 'dist\domain.mjs'),[Text.Encoding]::UTF8)
  $server = [IO.File]::ReadAllText((Join-Path $root 'dist\server.mjs'),[Text.Encoding]::UTF8)
  Check-Jsa 'compiled_build_marker' ($domain.Contains($expected) -and $server.Contains($expected))
  Check-Jsa 'four_sections' (([regex]::Matches($html,'class="ops-cluster ops-cluster-')).Count -eq 3 -and $html.Contains('id="ops-form"'))
  foreach($target in @('summary','records','diagnostic','settings')) {
    Check-Jsa ('navigation_' + $target) ($html.Contains('data-ops-section="' + $target + '"'))
  }
  foreach($title in @('ops-overview-title','ops-records-title','ops-diagnostic-title','ops-settings-title')) {
    Check-Jsa ('section_heading_' + $title) (([regex]::Matches($html,'id="' + $title + '"')).Count -eq 1)
  }
  Check-Jsa 'run_compare_controls' ($html.Contains('id="dry-compare-before"') -and $html.Contains('id="dry-compare-after"') -and $html.Contains('id="dry-compare-action"'))
  Check-Jsa 'candidate_diff_controls' ($html.Contains('id="dry-compare-detail-action"') -and $html.Contains('id="dry-compare-detail-rows"'))
  Check-Jsa 'candidate_search_controls' ($html.Contains('id="dry-compare-detail-search"') -and $html.Contains('id="dry-compare-detail-issue"') -and $html.Contains('id="dry-compare-detail-rule"'))
  Check-Jsa 'candidate_csv_export_control' ($html.Contains('id="dry-compare-export" disabled') -and $html.Contains('id="dry-compare-export-feedback"'))
  Check-Jsa 'candidate_csv_review_scope' ($html.Contains('id="dry-compare-export-state"') -and $html.Contains('id="dry-compare-export-scope"') -and $css.Contains('dry-compare-export-scope'))
  $js = [IO.File]::ReadAllText((Join-Path $root 'public\app.js'),[Text.Encoding]::UTF8)
  Check-Jsa 'candidate_csv_count_guard' ($js.Contains('isDryCompareExportCountConsistent') -and $js.Contains('x-jsa-export-count'))
  Check-Jsa 'candidate_csv_export_readonly' ($server.Contains("q.get('format')==='csv'") -and $server.Contains('buildCandidateDiffCsv') -and $server.Contains('X-JSA-Read-Only'))
  Check-Jsa 'candidate_csv_sanitizer' ((Test-Path -LiteralPath (Join-Path $root 'dist\run-candidate-export.mjs')) -and (Test-Path -LiteralPath (Join-Path $root 'src\run-candidate-export.mts')))
  Check-Jsa 'action_width_166' ($css.Contains('--ops-attention-action-width:166px'))
  Check-Jsa 'server_readonly_guard' ($server.Contains('productionWritesEnabled: false') -and $server.Contains('G3_READ_ONLY'))
  Write-Host ''
  Write-Host '[PASS] G3C20E_OFFLINE_PRECHECK' -ForegroundColor Green
  Write-Host ('Checks: ' + $script:checks)
  Write-Host 'Windows UI acceptance: PENDING (not automatically verified)' -ForegroundColor Yellow
  Write-Host 'Next: Start START_HERE.cmd and follow docs\G3C20E_WINDOWS_ACCEPTANCE_KO.md.'
  [void]$script:report.Add('[RESULT] OFFLINE_PRECHECK_PASS; WINDOWS_UI_ACCEPTANCE_PENDING')
} catch {
  Write-Host ('[FAIL] ' + $_.Exception.Message) -ForegroundColor Red
  [void]$script:report.Add('[RESULT] OFFLINE_PRECHECK_FAIL: ' + $_.Exception.Message)
  exit 1
} finally {
  try {
    $log = Join-Path $root 'logs'
    if (-not (Test-Path -LiteralPath $log)) { [IO.Directory]::CreateDirectory($log) | Out-Null }
    [IO.File]::WriteAllLines((Join-Path $log 'G3C20E_WINDOWS_PRECHECK_LAST.txt'),$script:report,(New-Object System.Text.UTF8Encoding($true)))
  } catch { Write-Host '[WARN] Precheck log could not be written.' -ForegroundColor Yellow }
}
exit 0
