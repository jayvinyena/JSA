# JSA Local UX-R5-A offline Windows acceptance, no Jira/Slack calls or settings writes.
# BUILD_MARKER: JSA_LOCAL_UXR5A_V1_5_86_20261201
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$expected='JSA_LOCAL_UXR5A_V1_5_86_20261201'
$results=New-Object 'System.Collections.Generic.List[string]'
function Check-UXR5A([string]$label,[bool]$ok){
 if(-not $ok){throw ('UXR5A_PRECHECK_FAILED: '+$label)}
 [void]$script:results.Add('[PASS] '+$label)
 Write-Host ('[PASS] '+$label) -ForegroundColor Green
}
try{
 & chcp 65001 > $null
 $enc=New-Object System.Text.UTF8Encoding($false)
 [Console]::InputEncoding=$enc;[Console]::OutputEncoding=$enc;$OutputEncoding=$enc
 Write-Host ('JSA Local UX-R5-A: '+$expected)
 foreach($file in @('START_HERE.cmd','public\index.html','public\app.js','public\app.css','dist\domain.mjs','dist\server.mjs','VERIFY_PACKAGE.ps1')){
  Check-UXR5A ('file_'+$file) (Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)
 }
 & (Join-Path $root 'VERIFY_PACKAGE.ps1')
 if($LASTEXITCODE -and $LASTEXITCODE -ne 0){throw 'SHA256_MANIFEST_FAILED'}
 Check-UXR5A 'sha256_manifest' $true
 $html=[IO.File]::ReadAllText((Join-Path $root 'public\index.html'),[Text.Encoding]::UTF8)
 $js=[IO.File]::ReadAllText((Join-Path $root 'public\app.js'),[Text.Encoding]::UTF8)
 $domain=[IO.File]::ReadAllText((Join-Path $root 'dist\domain.mjs'),[Text.Encoding]::UTF8)
 $server=[IO.File]::ReadAllText((Join-Path $root 'dist\server.mjs'),[Text.Encoding]::UTF8)
 Check-UXR5A 'version_marker' ($html.Contains($expected) -and $domain.Contains($expected) -and $server.Contains($expected))
 foreach($id in @('uxr5-base-list','uxr5-base-context','uxr5-base-total','uxr5-open-rule-settings','automation-draft-list')){
  Check-UXR5A ('ui_'+$id) ($html.Contains('id="'+$id+'"'))
 }
 Check-UXR5A 'project_rule_state' ($js.Contains('Array.isArray(p.enabledRules)') -and $js.Contains('function renderBaseRuleOverview()'))
 Check-UXR5A 'current_condition_state' ($js.Contains('최신 저장 조건') -and $js.Contains('조건 확인 불가'))
 Check-UXR5A 'settings_navigation_only' ($js.Contains("$('uxr5-open-rule-settings').addEventListener('click',()=>selectTab('config'))"))
 Check-UXR5A 'write_disabled' (($server -match 'productionWritesEnabled\s*:\s*false') -and ($server -match 'writeJson\(res,\s*403'))
 [void]$results.Add('[RESULT] OFFLINE_PRECHECK_PASS; WINDOWS_UI_ACCEPTANCE_PENDING')
 Write-Host '[PASS] UX-R5-A offline precheck complete. Windows actual UI acceptance is PENDING.' -ForegroundColor Green
}catch{
 [void]$results.Add('[RESULT] OFFLINE_PRECHECK_FAILED: '+$_.Exception.Message)
 Write-Host ('[FAIL] '+$_.Exception.Message) -ForegroundColor Red
 exit 1
}finally{
 try{
  $dir=Join-Path $root 'logs';if(-not(Test-Path $dir)){[IO.Directory]::CreateDirectory($dir)|Out-Null}
  [IO.File]::WriteAllLines((Join-Path $dir 'UXR5A_WINDOWS_PRECHECK_LAST.txt'),$results,(New-Object System.Text.UTF8Encoding($true)))
 }catch{Write-Host '[WARN] Could not write acceptance log.'}
}
exit 0
