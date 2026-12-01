@echo off
chcp 65001 >nul
call "%~dp0windows\RUN_JSA_LOCAL.cmd"
exit /b %ERRORLEVEL%
