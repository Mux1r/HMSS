@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-his.ps1" %*
set EXITCODE=%ERRORLEVEL%
if not "%HMSS_NO_PAUSE%"=="1" pause
exit /b %EXITCODE%
