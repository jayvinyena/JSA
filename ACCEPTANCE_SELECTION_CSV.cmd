@echo off
rem BUILD_MARKER: JSA_LOCAL_G3C16K_H1_V1_5_49_20261116 | selection CSV Windows launcher
rem HOTFIX_MARKER: JSA_G3C16K_H2_SELECTION_PICKER_20261116
rem HOTFIX_MARKER: JSA_G3C16K_H3_HEADER_DIAGNOSTIC_20261116
rem ASCII/CRLF only. No Jira connections or Production Write.
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
chcp 65001 >nul 2>&1
if not exist "%~dp0windows\ACCEPTANCE_SELECTION_CSV.ps1" (
  echo [JSA] ERROR: PowerShell verifier missing. Extract FULL ZIP.
  pause
  exit /b 2
)
where.exe powershell.exe >nul 2>&1
if errorlevel 1 (
  echo [JSA] ERROR: Windows PowerShell not found.
  pause
  exit /b 2
)
echo [JSA] Selected-review CSV precheck. NO Jira connection or write.
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0windows\ACCEPTANCE_SELECTION_CSV.ps1" -CsvPath "%~1"
set "RC=%ERRORLEVEL%"
echo(
if "%RC%"=="0" (echo [JSA] PASS. Check reports ZIP and open CSV in Excel.) else (echo [JSA] CHECK/FAIL. Exit code: %RC%)
pause
exit /b %RC%
