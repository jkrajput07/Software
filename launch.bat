@echo off
setlocal
cd /d "%~dp0"
set "PORT=%DEVVAULT_HTTP_PORT%"
if "%PORT%"=="" set "PORT=8765"

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:%PORT%/api/v1/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%"
  exit /b 0
)

for /f %%P in ('powershell -NoProfile -Command "$p = %PORT%; while ($p -lt 8800) { $used = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue; if (-not $used) { Write-Output $p; break }; $p++ }"') do set "PORT=%%P"

set "DEVVAULT_HTTP_PORT=%PORT%"
set "URL=http://127.0.0.1:%PORT%"

start "DevVault Server" cmd /c "cd /d ""%~dp0"" && set DEVVAULT_HTTP_PORT=%PORT% && start.bat"

powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(25); while ((Get-Date) -lt $deadline) { try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 '%URL%/api/v1/health'; if ($r.StatusCode -eq 200) { Start-Process '%URL%'; exit 0 } } catch {}; Start-Sleep -Milliseconds 400 }; Write-Host 'DevVault server did not respond in time. Check the DevVault Server window.'; exit 1"
if errorlevel 1 pause
exit /b 0
