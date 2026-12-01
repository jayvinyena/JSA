# BUILD_MARKER: JSA_LOCAL_G3C19H_V1_5_76_20261120 | Windows launcher, existing health gate and production write block
$ErrorActionPreference='Stop'
$proc=$null
$logFile=$null
function Log-Jsa([string]$message) {
  $line=('[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message)
  Write-Host $line
  if ($script:logFile) { Add-Content -LiteralPath $script:logFile -Value $line -Encoding UTF8 }
}
try {
  chcp 65001 > $null
  [Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
  [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
  $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
  $root=Split-Path -Parent $PSScriptRoot
  Set-Location -LiteralPath $root
  $logDir=Join-Path $root 'logs'
  if (-not (Test-Path -LiteralPath $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
  $logFile=Join-Path $logDir 'launcher_last.log'
  Set-Content -LiteralPath $logFile -Value ('JSA_G3C2_LAUNCH_H1_20261105 / ' + (Get-Date -Format 's')) -Encoding UTF8
  Log-Jsa ('Package root: ' + $root)
  foreach ($rel in @('dist\server.mjs','dist\live-candidate-recheck.mjs','dist\execution-plan.mjs','dist\store.mjs','dist\dry-run.mjs','dist\rule-drafts.mjs','dist\composed-rules.mjs','dist\evaluation.mjs','dist\baseline-evaluation.mjs','dist\parity.mjs','dist\g3c7-contract.mjs','dist\account.mjs','dist\account-service.mjs','dist\credential-vault.mjs','windows\JSA_CREDENTIAL.ps1','dist\demo.mjs','public\index.html','windows\JSA_NODE_PROBE.mjs')) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $rel) -PathType Leaf)) { throw ('파일 누락: ' + $rel) }
  }
  # Read the expected build identifier from the bundled application itself.
  # Never hardcode a launcher version independently from the server version.
  $domainFile = Join-Path $root 'dist\domain.mjs'
  if (-not (Test-Path -LiteralPath $domainFile -PathType Leaf)) { throw '파일 누락: dist\domain.mjs' }
  $domainSource = [IO.File]::ReadAllText($domainFile, [Text.Encoding]::UTF8)
  $markerPattern = '(?m)^\s*export\s+const\s+BUILD_MARKER\s*=\s*[''"](?<marker>JSA_LOCAL_[A-Za-z0-9_]+)[''"]'
  $markerMatch = [regex]::Match($domainSource, $markerPattern)
  if (-not $markerMatch.Success) { throw '패키지 빌드 식별자를 dist\domain.mjs에서 확인할 수 없습니다.' }
  $expectedMarker = $markerMatch.Groups['marker'].Value
  Log-Jsa ('Expected application marker: ' + $expectedMarker)
  . (Join-Path $PSScriptRoot 'NODE_RUNTIME.ps1')
  $runtime=Get-JsaNodeRuntime -ProbeScript (Join-Path $PSScriptRoot 'JSA_NODE_PROBE.mjs')
  Log-Jsa ('Verified runtime: ' + $runtime.Path + ' (' + $runtime.Version + ')')
  Log-Jsa ('JS exec proof: ' + $runtime.Probe)
  Log-Jsa 'Jira 계정은 실행 후 [Jira 계정 관리]에서 등록합니다. 기존 환경변수 인증도 호환됩니다.'
  $port=8765
  if ($env:JSA_PORT) { $port=[int]$env:JSA_PORT }
  $url='http://127.0.0.1:' + $port
  # A single server entrypoint. In Windows PowerShell 5.1, a comma here creates an
  # Object[] and Join-Path -ChildPath rejects it; the previous launcher crashed
  # before the Node process could start.
  $serverScript = Join-Path -Path $root -ChildPath 'dist\server.mjs'
  if (-not (Test-Path -LiteralPath $serverScript -PathType Leaf)) { throw '파일 누락: dist\server.mjs' }
  $psi=New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName=$runtime.Path
  $psi.Arguments='"' + $serverScript + '"'
  $psi.WorkingDirectory=$root
  $psi.UseShellExecute=$false
  $psi.CreateNoWindow=$false
  $psi.RedirectStandardOutput=$false
  $psi.RedirectStandardError=$false
  Clear-JsaContaminatingEnv $psi
  # Browser opening is managed by this launcher only AFTER the health endpoint is responding.
  $psi.EnvironmentVariables['JSA_AUTO_OPEN_BROWSER']='0'
  $proc=New-Object System.Diagnostics.Process
  $proc.StartInfo=$psi
  Log-Jsa ('Launching server: ' + $runtime.Path + ' "' + $serverScript + '"')
  if (-not $proc.Start()) { throw 'Node.js 서버 프로세스 시작 실패' }
  Log-Jsa ('Server PID: ' + $proc.Id)
  $ready=$false
  $lastError=''
  for ($attempt=0; $attempt -lt 24; $attempt++) {
    if ($proc.HasExited) { throw ('서버가 초기화 중 종료됨 (ExitCode=' + $proc.ExitCode + ')') }
    try {
      $req=[Net.WebRequest]::Create($url + '/api/health')
      $req.Proxy=$null; $req.Timeout=700; $req.ReadWriteTimeout=700
      $resp=$req.GetResponse()
      try {
        $reader=New-Object IO.StreamReader($resp.GetResponseStream())
        $raw=$reader.ReadToEnd(); $reader.Dispose()
        $health=$raw | ConvertFrom-Json
        if ($resp.StatusCode -eq [Net.HttpStatusCode]::OK -and $health.buildMarker -eq $expectedMarker -and $health.mode -eq 'G3_READ_ONLY') { $ready=$true; break }
        throw ('포트 응답은 있으나 실행 패키지의 서버가 아닙니다. expected=' + $expectedMarker + ', actual=' + $health.buildMarker + ', mode=' + $health.mode + ', url=' + $url)
      } finally { $resp.Dispose() }
    } catch {
      $lastError=$_.Exception.Message
      if ($lastError -match '포트 응답은 있으나 실행 패키지의 서버가 아닙니다') { throw $lastError }
    }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw ('서버 준비 상태 확인 실패: ' + $lastError + ' / ' + $url) }
  Log-Jsa ('[READY] ' + $url + '/api/health')
  try {
    Start-Process -FilePath $url
    Log-Jsa '[READY] Browser requested'
  } catch {
    Log-Jsa ('Browser auto-open failed, manually open: ' + $url)
  }
  Log-Jsa 'Press Ctrl+C to stop the server.'
  $proc.WaitForExit()
  $code=$proc.ExitCode
  Log-Jsa ('Server exited: ' + $code)
  exit [int]$code
} catch {
  Log-Jsa ('[ERROR] ' + $_.Exception.Message)
  if ($proc) { try { if (-not $proc.HasExited) { $proc.Kill() } } catch { } }
  Write-Host ('진단 로그: ' + $logFile) -ForegroundColor Yellow
  Write-Host 'logs\launcher_last.log 전체를 전달해 주세요. Jira API 토큰은 기록하지 않습니다.' -ForegroundColor Yellow
  exit 1
} finally {
  Remove-Item Env:JSA_JIRA_API_TOKEN -ErrorAction SilentlyContinue
  if ($proc) {
    try { if (-not $proc.HasExited) { $proc.Kill() } } catch { }
    $proc.Dispose()
  }
}
