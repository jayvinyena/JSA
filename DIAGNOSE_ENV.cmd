@echo off
chcp 65001 >nul
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\DIAGNOSE_NODE.ps1"
set "JSA_EXIT_CODE=%ERRORLEVEL%"
echo.
pause
exit /b %JSA_EXIT_CODE%
