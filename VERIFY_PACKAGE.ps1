# JSA Local G3-C20-D SHA-256 verifier (Windows PowerShell 5.1+)
# BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$manifest = Join-Path $root 'SHA256_MANIFEST.txt'
if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) { throw 'MANIFEST_NOT_FOUND' }
$required = @('START_HERE.cmd','RUN_LOCAL.cmd','package.json','public\index.html','public\app.js','public\app.css','dist\server.mjs')
foreach ($relative in $required) {
  $file = Join-Path $root $relative
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "REQUIRED_FILE_MISSING: $relative" }
}
$checked = 0
foreach ($line in (Get-Content -LiteralPath $manifest -Encoding UTF8)) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  if ($line -notmatch '^([0-9a-f]{64})  (.+)$') { throw 'MANIFEST_LINE_INVALID' }
  $expected = $matches[1]
  $unixPath = $matches[2]
  if ($unixPath -match '(^|/)\.\.(/|$)' -or $unixPath.StartsWith('/') -or $unixPath -match '^[A-Za-z]:') { throw 'UNSAFE_MANIFEST_PATH' }
  $relative = $unixPath.Replace('/', [IO.Path]::DirectorySeparatorChar)
  $path = Join-Path $root $relative
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "FILE_MISSING: $relative" }
  $actual = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actual -ne $expected) { throw "SHA256_MISMATCH: $relative" }
  $checked++
}
Write-Host "[PASS] JSA_UXR5B_SHA256_VERIFIED files=$checked" -ForegroundColor Green
