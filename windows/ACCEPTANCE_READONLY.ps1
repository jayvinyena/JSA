# BUILD_MARKER: JSA_LOCAL_G3C16I_H1_V1_5_45_20261111 | Windows GET-only Jira editmeta acceptance
# This script never accesses Jira tokens, issues Jira mutation requests, or logs raw Jira response payloads.
param(
  [string]$ProjectKey='DEMO',
  [string[]]$IssueKeys=@('DEMO-7813','DEMO-8965'),
  [int]$Port=8765
)
$ErrorActionPreference='Stop'
chcp 65001 > $null
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$marker='JSA_LOCAL_G3C16I_H1_V1_5_45_20261111'
$base='http://127.0.0.1:'+ $Port
$reportDir=Join-Path (Split-Path -Parent $PSScriptRoot) 'reports'
New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
$stamp=Get-Date -Format 'yyyyMMdd_HHmmss'
$runDir=Join-Path $reportDir ('_H6_'+$stamp)
New-Item -ItemType Directory -Path $runDir -Force | Out-Null
$zipOut=Join-Path $reportDir ('JSA_H6_'+$ProjectKey+'_READONLY_'+$stamp+'.zip')
function Get-LocalJson([string]$path) {
  return Invoke-RestMethod -Method Get -Uri ($base+$path) -TimeoutSec 35 -ErrorAction Stop
}
$records=New-Object 'System.Collections.Generic.List[object]'
$errors=New-Object 'System.Collections.Generic.List[object]'
$readiness='NOT_TESTED'
$gateChecked=$false
try {
  $health=Get-LocalJson '/api/health'
  $status=Get-LocalJson '/api/production/status'
  if ($health.productionWritesEnabled -ne $false -or $status.productionWritesEnabled -ne $false) {
    throw '안전 정책 확인 실패: Production Write 비활성 상태가 아닙니다.'
  }
  $gateChecked=$true
  if ($health.buildMarker -ne $marker){throw ('기준 버전 불일치: '+$health.buildMarker+' / 기대: '+$marker)}
  $profiles=Get-LocalJson '/api/profiles'
  $matches=@($profiles.profiles | Where-Object { $_.projectKey -eq $ProjectKey -and $_.sourceMode -eq 'JIRA' })
  if($matches.Count -ne 1){
    throw ('프로젝트 '+$ProjectKey+'의 Jira 프로필이 정확히 1개여야 합니다. 현재 '+$matches.Count+'개. 앱에서 확인하세요.')
  }
  $profileId=[string]$matches[0].id
  $readiness='READY_READ_ONLY'
  foreach ($key in $IssueKeys) {
    $key=$key.Trim().ToUpperInvariant()
    if ($key -notmatch ('^'+[regex]::Escape($ProjectKey)+'-[1-9][0-9]*$')) {
      $errors.Add([pscustomobject]@{issueKey=$key;reason='프로젝트 범위와 키 형식 불일치'})
      continue
    }
    try {
      # This existing JSA endpoint calls only GET /editmeta + GET /transitions.
      $uri='/api/composed-rules/issue-capabilities?profileId='+[uri]::EscapeDataString($profileId)+'&issueKey='+[uri]::EscapeDataString($key)
      $result=Get-LocalJson $uri
      if ($null -eq $result.acceptance -or $result.acceptance.productionWritesEnabled -ne $false -or $result.acceptance.canExecute -ne $false) {
        throw 'READ-ONLY 증거 또는 안전 플래그가 없습니다.'
      }
      # Store only the server-side sanitized evidence: never raw Jira payload or account info.
      $records.Add($result.acceptance)
      Write-Host ('[PASS] '+$key+' editmeta / transitions GET 증거 확보') -ForegroundColor Green
    } catch {
      # Do not retain raw server exception response or potentially sensitive API headers.
      $errors.Add([pscustomobject]@{issueKey=$key;reason='READ_ONLY_LOOKUP_FAILED';detail='앱의 일감별 확인 화면과 Jira 인증 상태를 확인하세요.'})
      Write-Host ('[CHECK] '+$key+' GET 조회 실패 · 앱/인증 확인 필요') -ForegroundColor Yellow
    }
  }
} catch {
  $readiness='BLOCKED'
  # Only the local, pre-defined status; do not copy raw exception response into evidence.
  $errors.Add([pscustomobject]@{reason='LOCAL_PRECHECK_FAILED';detail='JSA v1.5.45 서버 실행, 프로필, Production Write 차단 여부를 확인하세요.'})
  Write-Host '[BLOCK] 로컬 검증 사전조건 미충족 · JSA 실행/버전/프로필 확인' -ForegroundColor Red
}
$report=[ordered]@{
  buildMarker=$marker;contract='G3C16G_H6_EDITMETA_READONLY_V1';date=(Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz');
  projectKey=$ProjectKey;requestedIssues=@($IssueKeys);status=$readiness;
  checkedCount=$records.Count;failedCount=$errors.Count;
  productionWriteGateChecked=$gateChecked;productionWritesEnabled=$(if($gateChecked){$false}else{$null});appliedCount=0;approvalGranted=$false;
  evidence=@($records.ToArray());issues=@($errors.ToArray());
  note='이 보고서는 로컬 JSA의 조회 전용 메타데이터를 요약합니다. 실제 수정 권한/Workflow Validator/실행 성공을 보장하지 않습니다.'
}
$utf8Bom=New-Object System.Text.UTF8Encoding($true)
$json=$report | ConvertTo-Json -Depth 20
[System.IO.File]::WriteAllText((Join-Path $runDir 'ACCEPTANCE_EVIDENCE.json'),$json,$utf8Bom)
$readme=@'
JSA Local G3-C16G-H6 Windows READ-ONLY Acceptance
- 인증 토큰, 계정명, 일감 본문, Jira 원본 응답은 패키지에 포함하지 않습니다.
- 프로젝트 일감에 대한 GET editmeta + GET transitions 응답을 로컬 JSA가 요약했습니다.
- CANDIDATE 는 편집 승인/실제 반영 가능 확정을 의미하지 않습니다.
- 실제 Jira Production Write는 항상 차단 상태여야 합니다.
- 실패 건의 원인은 앱의 일감별 확인 화면 및 인증 설정에서 확인하십시오.
'@
[System.IO.File]::WriteAllText((Join-Path $runDir 'README_READONLY.txt'),$readme,$utf8Bom)
try {
  $files=@((Join-Path $runDir 'ACCEPTANCE_EVIDENCE.json'),(Join-Path $runDir 'README_READONLY.txt'))
  Compress-Archive -LiteralPath $files -DestinationPath $zipOut -CompressionLevel Optimal -Force
  if(-not (Test-Path -LiteralPath $zipOut -PathType Leaf)){throw 'ZIP 생성 결과를 찾지 못했습니다.'}
  $hash=(Get-FileHash -Algorithm SHA256 -LiteralPath $zipOut).Hash
  Write-Host ('[ZIP] '+$zipOut)
  Write-Host ('[SHA256] '+$hash)
  Write-Host ('[RESULT] '+$readiness+' · 성공 '+$records.Count+'건 / 확인 필요 '+$errors.Count+'건')
} finally {
  Remove-Item -LiteralPath $runDir -Recurse -Force -ErrorAction SilentlyContinue
}
if ($readiness -ne 'READY_READ_ONLY' -or $errors.Count -gt 0){exit 2}
exit 0
