# BUILD_MARKER: JSA_G3C2_LAUNCH_H1_20261105 | preflight Test-Path
$ErrorActionPreference='Stop'
chcp 65001 > $null
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$root = Split-Path -Parent $PSScriptRoot
$required = @('START_HERE.cmd','ACCEPTANCE_READONLY.cmd','windows\ACCEPTANCE_READONLY.ps1','dist\issue-acceptance.mjs','DIAGNOSE_ENV.cmd','RUN_LOCAL.cmd','windows\NODE_RUNTIME.ps1','dist\server.mjs','dist\live-candidate-recheck.mjs','dist\domain.mjs','dist\store.mjs','dist\jira.mjs','dist\dry-run.mjs','dist\rule-drafts.mjs','dist\composed-rules.mjs','dist\demo.mjs','dist\evaluation.mjs','dist\baseline-evaluation.mjs','dist\parity.mjs','dist\g3c7-contract.mjs','dist\account.mjs','dist\account-service.mjs','dist\credential-vault.mjs','windows\JSA_CREDENTIAL.ps1','docs\G3C7_OPERATING_META_TEMPLATE.json','docs\G3C7_IMPLEMENTATION_KO.md','fixtures\DEMO_CANDIDATES_SYNTHETIC.csv','public\index.html','public\app.js','public\app.css','README_KO.md','docs\G0_BASELINE_CONTRACT_KO.md','docs\G3C2_PARITY_ACCEPTANCE_KO.md')
$missing = @()
foreach ($entry in $required) {if (-not (Test-Path -LiteralPath (Join-Path $root $entry) -PathType Leaf)) {$missing += $entry}}
if ($missing.Count -gt 0) {Write-Host ('[FAIL] Missing files: ' + ($missing -join ', ')) -ForegroundColor Red;exit 1}
Write-Host '[PASS] 필수 파일 Test-Path 완료 (G3 READ_ONLY)' -ForegroundColor Green
exit 0
