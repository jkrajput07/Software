@echo off
setlocal
cd /d "%~dp0"
where psql >nul 2>&1 || goto fail
where npm.cmd >nul 2>&1 || goto fail
if not exist ".venv\Scripts\python.exe" (
  if defined DEVVAULT_PYTHON (
    "%DEVVAULT_PYTHON%" -m venv .venv || goto fail
  ) else (
    py -3 -m venv .venv || goto fail
  )
)
".venv\Scripts\python.exe" -m pip install -r backend\requirements.lock || goto fail
call npm.cmd --prefix frontend ci || goto fail
call npm.cmd --prefix frontend run build || goto fail
".venv\Scripts\python.exe" scripts\migrate.py || goto fail
echo Setup complete. Run start.bat.
exit /b 0
:fail
echo Setup failed. Verify Python, Node.js, PostgreSQL and the messages above.
pause
exit /b 1
