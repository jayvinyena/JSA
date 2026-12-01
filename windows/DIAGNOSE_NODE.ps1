# BUILD_MARKER: JSA_G3C2_LAUNCH_H1_20261105 | direct JS execution diagnosis
$ErrorActionPreference='Stop'
chcp 65001 > $null
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$root = Split-Path -Parent $PSScriptRoot
Write-Host '[JSA] Runtime diagnostic (without Jira network or credentials)' -ForegroundColor Cyan
. (Join-Path $PSScriptRoot 'NODE_RUNTIME.ps1')
try {
  $rt = Get-JsaNodeRuntime -ProbeScript (Join-Path $PSScriptRoot 'JSA_NODE_PROBE.mjs')
  Write-Host ('[PASS] Genuine Node: ' + $rt.Version) -ForegroundColor Green
  Write-Host ('[PASS] Path: ' + $rt.Path) -ForegroundColor Green
  Write-Host ('[PASS] JavaScript execution: ' + $rt.Probe) -ForegroundColor Green
  Write-Host ('[PASS] Actual execPath: ' + $rt.ActualExecPath) -ForegroundColor Green
} catch {
  Write-Host ('[FAIL] ' + $_.Exception.Message) -ForegroundColor Red
  exit 1
}
foreach ($rel in @('START_HERE.cmd','dist\server.mjs','dist\store.mjs','dist\dry-run.mjs','dist\rule-drafts.mjs','dist\evaluation.mjs','public\index.html')) {
  $p=Join-Path $root $rel
  if (Test-Path -LiteralPath $p -PathType Leaf) { Write-Host ('[PASS] ' + $rel) -ForegroundColor Green }
  else { Write-Host ('[FAIL] ' + $rel) -ForegroundColor Red; exit 2 }
}
exit 0
