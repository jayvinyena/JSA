@echo off
chcp 65001 >nul
call "%~dp0RUN_LOCAL.cmd"
exit /b %ERRORLEVEL%
