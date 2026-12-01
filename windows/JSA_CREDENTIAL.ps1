# BUILD_MARKER: JSA_LOCAL_G3C8_V1_5_9_20261106 | Windows DPAPI CurrentUser; secret bytes never written to logs
param(
 [Parameter(Mandatory=$true)][ValidateSet('save','load','remove')][string]$Action,
 [Parameter(Mandatory=$true)][string]$CredentialId,
 [Parameter(Mandatory=$true)][string]$VaultDir
)
$ErrorActionPreference='Stop'
try {
  [Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
  [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
  if ($CredentialId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Invalid credential ID' }
  Add-Type -AssemblyName System.Security
  $file=Join-Path $VaultDir ($CredentialId + '.dpapi')
  $entropy=[Text.Encoding]::UTF8.GetBytes('TinyDec.JSA.Local.DPAPI.v1')
  if ($Action -eq 'save') {
    if (-not (Test-Path -LiteralPath $VaultDir)) { New-Item -ItemType Directory -Path $VaultDir -Force | Out-Null }
    $encoded=[Console]::In.ReadToEnd().Trim()
    if (-not $encoded) { throw 'Empty credential input' }
    $plain=[Convert]::FromBase64String($encoded)
    try {
      $cipher=[Security.Cryptography.ProtectedData]::Protect($plain,$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser)
      $tmp=Join-Path $VaultDir ($CredentialId + '.' + [guid]::NewGuid().ToString('N') + '.tmp')
      try { [IO.File]::WriteAllBytes($tmp,$cipher); Move-Item -LiteralPath $tmp -Destination $file -Force }
      finally { if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force } }
    } finally { [Array]::Clear($plain,0,$plain.Length) }
  } elseif ($Action -eq 'load') {
    $cipher=[IO.File]::ReadAllBytes($file)
    $plain=[Security.Cryptography.ProtectedData]::Unprotect($cipher,$entropy,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    try { [Console]::Out.Write([Convert]::ToBase64String($plain)) }
    finally { [Array]::Clear($plain,0,$plain.Length) }
  } else {
    if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
  }
  exit 0
} catch { [Console]::Error.WriteLine('DPAPI operation failed'); exit 1 }
