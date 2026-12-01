@echo off
setlocal EnableExtensions DisableDelayedExpansion
REM BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201
chcp 65001 >nul
title JSA Local UX-R5-B Windows Offline Acceptance
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\UXR5B_ACCEPT.ps1"
set "JSA_EXIT=%ERRORLEVEL%"
echo.
if "%JSA_EXIT%"=="0" (echo [PASS] Offline precheck. Windows UI acceptance remains PENDING.) else (echo [FAIL] Offline precheck. See log output.)
echo This window will stay open until a key is pressed.
pause >nul
endlocal & exit /b %JSA_EXIT%
