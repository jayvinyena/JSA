@echo off
rem HOTFIX_MARKER: JSA_G3C16I_H1_CSV_ACCEPTANCE_ASCII_CRLF_20261111
rem ASCII/CRLF launcher. Does not access Jira or change files except local reports.
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
chcp 65001 >nul 2>&1
if not exist "%~dp0windows\ACCEPTANCE_CSV.ps1" (
  echo [JSA CSV] ERROR: Acceptance PowerShell script not found.
  echo Extract the FULL ZIP before retrying.
  pause
  exit /b 2
)
where.exe powershell.exe >nul 2>&1
if errorlevel 1 (
  echo [JSA CSV] ERROR: Windows PowerShell not found.
  pause
  exit /b 2
)
echo [JSA CSV] Read-only CSV / Excel compatibility precheck. Jira writes remain BLOCKED.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\ACCEPTANCE_CSV.ps1" -CsvPath "%~1"
set "RC=%ERRORLEVEL%"
echo(
if "%RC%"=="0" (echo [JSA CSV] PASS. Review reports ZIP and open the downloaded CSV in Excel.) else (echo [JSA CSV] CHECK or FAIL. Exit code: %RC%)
pause
exit /b %RC%
