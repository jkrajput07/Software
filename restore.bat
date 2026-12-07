@echo off
setlocal
cd /d "%~dp0"
".venv\Scripts\python.exe" scripts\restore.py %*
if errorlevel 1 (
  pause
  exit /b 1
)
exit /b 0
