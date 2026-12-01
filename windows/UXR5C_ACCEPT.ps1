# JSA Local UX-R5-C offline acceptance — never makes Jira/Slack network calls.
# BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$expected = 'JSA_LOCAL_UXR5C_V1_5_88_20261201'
$records = New-Object System.Collections.Generic.List[string]
function Check([string]$label,[bool]$ok) {
 if(-not $ok) { throw ('UXR5C_PRECHECK_FAILED: '+$label) }
 [void]$script:records.Add('[PASS] '+$label)
 Write-Host ('[PASS] '+$label) -ForegroundColor Green
}
try {
 & chcp 65001 > $null
 $enc = New-Object System.Text.UTF8Encoding($false)
 [Console]::InputEncoding=$enc; [Console]::OutputEncoding=$enc; $OutputEncoding=$enc
 foreach($file in @('START_HERE.cmd','public\index.html','public\app.js','public\app.css','dist\domain.mjs','dist\server.mjs','VERIFY_PACKAGE.ps1')) {
  Check ('file_'+$file) (Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)
 }
 & (Join-Path $root 'VERIFY_PACKAGE.ps1')
 if($LASTEXITCODE -and $LASTEXITCODE -ne 0){ throw 'SHA256_MANIFEST_FAILED' }
 Check 'sha256_manifest' $true
 $html=[IO.File]::ReadAllText((Join-Path $root 'public\index.html'),[Text.Encoding]::UTF8)
 $js=[IO.File]::ReadAllText((Join-Path $root 'public\app.js'),[Text.Encoding]::UTF8)
 $server=[IO.File]::ReadAllText((Join-Path $root 'dist\server.mjs'),[Text.Encoding]::UTF8)
 $domain=[IO.File]::ReadAllText((Join-Path $root 'dist\domain.mjs'),[Text.Encoding]::UTF8)
 Check 'build_marker' ($html.Contains($expected) -and $server.Contains($expected) -and $domain.Contains($expected))
 foreach($id in @('uxr5-base-list','uxr5b-pending','uxr5b-save','uxr5b-cancel','uxr5b-feedback','uxr5c-custom-list','uxr5c-custom-query','uxr5c-history')) {
  Check ('ui_'+$id) ($html.Contains('id="'+$id+'"'))
 }
 Check 'uxr5c_structure' ($js.Contains('function renderUxr5cCustomRules') -and $js.Contains('function openUxr5cRuleHistory'))
 Check 'direct_rule_actions' ($js.Contains('function openBaseRuleCondition') -and $js.Contains('function prepareBaseRuleDryRun'))
 Check 'explicit_rule_save' ($js.Contains('expectedUpdatedAt:pending.updatedAt') -and $server.Contains('enabled-rules'))
 Check 'jira_write_disabled' (($server -match 'productionWritesEnabled\s*:\s*false') -and ($server -match 'writeJson\(res,\s*403'))
 [void]$records.Add('[RESULT] OFFLINE_PRECHECK_PASS; WINDOWS_UI_ACCEPTANCE_PENDING')
 Write-Host '[PASS] Offline checks completed. Windows UI acceptance remains PENDING.' -ForegroundColor Green
}catch{
 [void]$records.Add('[RESULT] OFFLINE_PRECHECK_FAILED: '+$_.Exception.Message)
 Write-Host ('[FAIL] '+$_.Exception.Message) -ForegroundColor Red
 exit 1
}finally{
 try{
  $dir=Join-Path $root 'logs';if(-not(Test-Path $dir)){[IO.Directory]::CreateDirectory($dir)|Out-Null}
  [IO.File]::WriteAllLines((Join-Path $dir 'UXR5C_WINDOWS_PRECHECK_LAST.txt'),$records,(New-Object System.Text.UTF8Encoding($true)))
 }catch{ Write-Host '[WARN] Could not write acceptance log.' }
}
exit 0
