@echo off
rem HOTFIX_MARKER: JSA_G3C16G_H7_CMD_ASCII_CRLF_20261111
rem Preserve server BUILD_MARKER JSA_LOCAL_G3C16I_V1_5_44_20261111.
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
chcp 65001 >nul 2>&1
if not exist "%~dp0windows\ACCEPTANCE_READONLY.ps1" (
  echo [JSA H7] ERROR: Windows acceptance script was not found.
  echo Extract the FULL ZIP to a new directory and retry.
  pause
  exit /b 2
)
where.exe powershell.exe >nul 2>&1
if errorlevel 1 (
  echo [JSA H7] ERROR: Windows PowerShell was not found.
  pause
  exit /b 2
)
echo [JSA H7] Starting READ-ONLY acceptance. Jira Production Write remains blocked.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\ACCEPTANCE_READONLY.ps1"
set "RC=%ERRORLEVEL%"
echo(
if "%RC%"=="0" (
  echo [JSA H7] PASS. Check the reports folder for the evidence ZIP.
) else (
  echo [JSA H7] CHECK/FAIL. Exit code: %RC%
  echo Check START_HERE.cmd, the DEMO Jira profile, and the reports folder.
)
echo [JSA H7] Exit code: %RC%
pause
exit /b %RC%
