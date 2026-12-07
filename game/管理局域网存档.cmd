@echo off
setlocal
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is required on the host computer.
  pause
  exit /b 1
)
node.exe "%~dp0lan\room-menu.cjs" %*
if not errorlevel 1 exit /b 0
pause
exit /b 1
