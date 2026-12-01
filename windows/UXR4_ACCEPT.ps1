# JSA Local UX-R4 v1.5.85 Windows OFFLINE precheck; no network and no app writes.
# BUILD_MARKER: JSA_LOCAL_UXR4_V1_5_85_20261201
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$expected = 'JSA_LOCAL_UXR4_V1_5_85_20261201'
$checks = 0
$logLines = New-Object 'System.Collections.Generic.List[string]'
function Check-Jsa([string]$name, [bool]$ok) {
  if (-not $ok) { throw ('UXR4_PRECHECK_FAILED: ' + $name) }
  $script:checks++
  [void]$script:logLines.Add('[PASS] ' + $name)
  Write-Host ('[PASS] ' + $name) -ForegroundColor Green
}
try {
  & chcp 65001 > $null
  $enc = New-Object System.Text.UTF8Encoding($false)
  [Console]::InputEncoding = $enc
  [Console]::OutputEncoding = $enc
  $OutputEncoding = $enc
  Write-Host ('JSA Local UX-R4 v1.5.85: ' + $expected)
  foreach ($file in @('START_HERE.cmd','RUN_LOCAL.cmd','public\index.html','public\app.css','public\app.js','dist\domain.mjs','dist\server.mjs','VERIFY_PACKAGE.ps1')) {
    Check-Jsa ('required_' + $file) (Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)
  }
  & (Join-Path $root 'VERIFY_PACKAGE.ps1')
  if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw 'SHA256_MANIFEST_FAILED' }
  Check-Jsa 'manifest_sha256' $true
  $html=[IO.File]::ReadAllText((Join-Path $root 'public\index.html'),[Text.Encoding]::UTF8)
  $js=[IO.File]::ReadAllText((Join-Path $root 'public\app.js'),[Text.Encoding]::UTF8)
  $domain=[IO.File]::ReadAllText((Join-Path $root 'dist\domain.mjs'),[Text.Encoding]::UTF8)
  $server=[IO.File]::ReadAllText((Join-Path $root 'dist\server.mjs'),[Text.Encoding]::UTF8)
  Check-Jsa 'build_marker' ($html.Contains($expected) -and $domain.Contains($expected) -and $server.Contains($expected))
  $css=[IO.File]::ReadAllText((Join-Path $root 'public\app.css'),[Text.Encoding]::UTF8)
  foreach ($token in @('--uxr4-text','--uxr4-muted','--uxr4-table-row','UX-R4 v1.5.85')) {
    Check-Jsa ('style_' + $token) ($css.Contains($token))
  }

  foreach ($tab in @('automation','dryrun','operations','config')) {
    Check-Jsa ('primary_' + $tab) ($html.Contains('data-tab="' + $tab + '"'))
  }
  foreach ($tab in @('rules','accounts','history','inspect')) {
    Check-Jsa ('secondary_' + $tab) ($html.Contains('data-workspace-view="' + $tab + '"') -and $html.Contains('data-panel="' + $tab + '"'))
  }
  foreach ($action in @('dry-new','dry-compare','operations','reference')) {
    Check-Jsa ('quick_' + $action) ($html.Contains('data-uxr1-action="' + $action + '"'))
  }
  foreach ($view in @('prepare','review','history','compare')) {
    Check-Jsa ('dry_view_' + $view) ($html.Contains('data-uxr1-dry="' + $view + '"'))
  }
  Check-Jsa 'operations_recent_compare' ($js.Contains('ops-overview-recent-actions') -and $js.Contains('function openUxr3Comparison(runId,source)'))
  Check-Jsa 'completed_run_compare_shortcut' ($html.Contains('id="uxr3-compare-selected"') -and $js.Contains('planUxr3RunComparison'))
  Check-Jsa 'return_to_operations' ($html.Contains('id="uxr3-operations-shortcut"'))
  Check-Jsa 'comparison_only_by_user' ($js.Contains('이전 실행을 제안했습니다. 두 실행을 확인하고 집계 비교를 직접 누르세요.'))
  Check-Jsa 'rule_save_handoff' ($html.Contains('id="uxr2-handoff-dry"') -and $js.Contains('function prepareSavedRuleDryRun()'))
  Check-Jsa 'completed_run_result_jump' ($html.Contains('id="uxr2-result-shortcut"') -and $js.Contains('function syncUxr2DryShortcuts()'))
  Check-Jsa 'scoped_run_context' ($js.Contains('uxr1DryContexts=new Map()') -and $js.Contains('restoreDryContext(id)'))
  Check-Jsa 'safe_run_compare' ($js.Contains('compareCompletedDryRuns') -and $js.Contains('renderDryRunCompareOptions'))
  Check-Jsa 'jira_production_write_disabled' (($server -match 'productionWritesEnabled\s*:\s*false') -and ($server -match 'writeJson\(res,\s*403'))
  [void]$logLines.Add('[RESULT] OFFLINE_PRECHECK_PASS; WINDOWS_UI_ACCEPTANCE_PENDING')
  Write-Host ('[PASS] UX-R4 offline precheck; checks=' + $checks) -ForegroundColor Green
  Write-Host 'Windows UI acceptance is still PENDING.' -ForegroundColor Yellow
} catch {
  Write-Host ('[FAIL] ' + $_.Exception.Message) -ForegroundColor Red
  [void]$logLines.Add('[RESULT] OFFLINE_PRECHECK_FAIL: ' + $_.Exception.Message)
  exit 1
} finally {
  try {
    $dir=Join-Path $root 'logs'
    if (-not (Test-Path -LiteralPath $dir)) { [IO.Directory]::CreateDirectory($dir) | Out-Null }
    [IO.File]::WriteAllLines((Join-Path $dir 'UXR4_WINDOWS_PRECHECK_LAST.txt'),$logLines,(New-Object System.Text.UTF8Encoding($true)))
  } catch { Write-Host '[WARN] Could not write log.' -ForegroundColor Yellow }
}
exit 0
