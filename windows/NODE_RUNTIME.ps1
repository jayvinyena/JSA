# BUILD_MARKER: JSA_G3C2_LAUNCH_H1_20261105 | Genuine Node runtime and execution proof
function Clear-JsaContaminatingEnv([System.Diagnostics.ProcessStartInfo]$start) {
  foreach ($name in @('NODE_OPTIONS','NODE_PATH','ELECTRON_RUN_AS_NODE','VSCODE_NODE_OPTIONS','VSCODE_INSPECTOR_OPTIONS','VSCODE_CLI','VSCODE_IPC_HOOK_CLI')) {
    if ($start.EnvironmentVariables.ContainsKey($name)) { $start.EnvironmentVariables.Remove($name) }
  }
}
function Get-JsaNodeRuntime {
  [CmdletBinding()]
  param([Parameter(Mandatory=$true)][string]$ProbeScript)
  $candidatePaths = New-Object 'System.Collections.Generic.List[string]'
  $sources = @()
  if ($env:JSA_NODE_EXE) { $sources += [string]$env:JSA_NODE_EXE }
  if ($env:ProgramFiles) { $sources += (Join-Path $env:ProgramFiles 'nodejs\node.exe') }
  if (${env:ProgramFiles(x86)}) { $sources += (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe') }
  if ($env:LOCALAPPDATA) { $sources += (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe') }
  if ($env:NVM_SYMLINK) { $sources += (Join-Path $env:NVM_SYMLINK 'node.exe') }
  if ($env:VOLTA_HOME) { $sources += (Join-Path $env:VOLTA_HOME 'bin\node.exe') }
  if ($env:WINDIR) {
    $whereExe = Join-Path $env:WINDIR 'System32\where.exe'
    if (Test-Path -LiteralPath $whereExe -PathType Leaf) {
      try {
        $found = @(& $whereExe node.exe 2>$null)
        foreach ($item in $found) { if ($item) { $sources += [string]$item } }
      } catch { }
    }
  }
  foreach ($candidate in $sources) {
    if ([string]::IsNullOrWhiteSpace($candidate)) { continue }
    try { $full = [IO.Path]::GetFullPath($candidate.Trim(' ', '"')) } catch { continue }
    if (-not ($full -match '(?i)\\node\.exe$')) { continue }
    if (-not $candidatePaths.Contains($full)) { $candidatePaths.Add($full) }
  }
  foreach ($candidate in $candidatePaths) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
    if ($candidate -match '(?i)(Microsoft VS Code|\\VSCode\\|\\\.vscode\\|\\resources\\app\\|\\Electron\\|\\WindowsApps\\)') {
      Write-Host ('[JSA][SKIP] Editor/Electron path: ' + $candidate) -ForegroundColor Yellow
      continue
    }
    try {
      $info = [Diagnostics.FileVersionInfo]::GetVersionInfo($candidate)
      $description = ([string]$info.ProductName) + ' ' + ([string]$info.FileDescription)
      if ($description -notmatch '(?i)node(?:\.js)?') { continue }
      $psi = New-Object System.Diagnostics.ProcessStartInfo
      $psi.FileName = $candidate
      $psi.Arguments = '"' + $ProbeScript + '"'
      $psi.UseShellExecute = $false
      $psi.CreateNoWindow = $true
      $psi.RedirectStandardOutput = $true
      $psi.RedirectStandardError = $true
      Clear-JsaContaminatingEnv $psi
      $proc = New-Object System.Diagnostics.Process
      $proc.StartInfo = $psi
      try {
        if (-not $proc.Start()) { continue }
        if (-not $proc.WaitForExit(5000)) {
          try { $proc.Kill() } catch { }
          Write-Host ('[JSA][SKIP] Node execution timed out: ' + $candidate) -ForegroundColor Yellow
          continue
        }
        $stdout = $proc.StandardOutput.ReadToEnd().Trim()
        $stderr = $proc.StandardError.ReadToEnd().Trim()
        if ($proc.ExitCode -ne 0) {
          Write-Host ('[JSA][SKIP] Node JS probe failed: ' + $candidate) -ForegroundColor Yellow
          if ($stderr) { Write-Host ($stderr.Substring(0,[Math]::Min($stderr.Length,300))) -ForegroundColor Yellow }
          continue
        }
        $obj = $stdout | ConvertFrom-Json -ErrorAction Stop
        if ($obj.marker -ne 'JSA_NODE_EXECUTION_OK_V103' -or $obj.release -ne 'node' -or $obj.electron -eq $true) {
          Write-Host ('[JSA][SKIP] JS probe returned unexpected runtime: ' + $candidate) -ForegroundColor Yellow
          continue
        }
        if ([string]$obj.execPath -notmatch '(?i)\\node\.exe$') { continue }
        $m=[regex]::Match([string]$obj.version,'^v(\d+)\.(\d+)\.(\d+)$')
        if (-not $m.Success) { continue }
        $major=[int]$m.Groups[1].Value; $minor=[int]$m.Groups[2].Value
        if ($major -lt 22 -or ($major -eq 22 -and $minor -lt 16)) { continue }
        return [PSCustomObject]@{Path=$candidate; Version=[string]$obj.version; Probe='JSA_NODE_EXECUTION_OK_V103'; ActualExecPath=[string]$obj.execPath}
      } finally { $proc.Dispose() }
    } catch { Write-Host ('[JSA][SKIP] Node candidate failed: ' + $candidate + ' (' + $_.Exception.Message + ')') -ForegroundColor Yellow }
  }
  throw '검증된 독립형 Node.js 22.16 이상을 찾지 못했습니다. 환경 변수를 점검하거나 JSA_NODE_EXE에 node.exe 절대 경로를 지정하세요.'
}
