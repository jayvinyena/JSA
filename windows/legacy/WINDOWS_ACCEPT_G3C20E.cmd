@echo off
setlocal EnableExtensions DisableDelayedExpansion
REM BUILD_MARKER: JSA_LOCAL_G3C20E_V1_5_81_20261201
chcp 65001 >nul
title JSA Local G3-C20-E Windows Acceptance Precheck
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\G3C20E_ACCEPT.ps1"
set "JSA_G3C20E_EXIT=%ERRORLEVEL%"
echo.
if "%JSA_G3C20E_EXIT%"=="0" (echo [PASS] OFFLINE_PRECHECK. Windows UI acceptance remains PENDING.) else (echo [FAIL] OFFLINE_PRECHECK. See output above.)
echo Press any key to close this window.
pause >nul
endlocal & exit /b %JSA_G3C20E_EXIT%
