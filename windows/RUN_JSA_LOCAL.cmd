@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0.."
if not exist "dist\server.mjs" (
  echo [ERROR] ZIP extraction incomplete: dist\server.mjs missing.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0RUN_JSA_LOCAL.ps1"
set "JSA_EXIT_CODE=%ERRORLEVEL%"
echo.
echo [JSA] Server ended. This console will remain open until a key is pressed.
pause
exit /b %JSA_EXIT_CODE%
