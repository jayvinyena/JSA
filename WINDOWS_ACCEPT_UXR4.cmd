@echo off
setlocal EnableExtensions DisableDelayedExpansion
REM BUILD_MARKER: JSA_LOCAL_UXR4_V1_5_85_20261201
chcp 65001 >nul
title JSA Local UX-R4 Windows Offline Acceptance
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\UXR4_ACCEPT.ps1"
set "JSA_EXIT=%ERRORLEVEL%"
echo.
if "%JSA_EXIT%"=="0" (echo [PASS] Offline precheck. Windows UI acceptance remains PENDING.) else (echo [FAIL] Offline precheck. See log output.)
echo This window will remain open until a key is pressed.
pause >nul
endlocal & exit /b %JSA_EXIT%
