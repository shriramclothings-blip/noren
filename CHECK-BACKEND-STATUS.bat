@echo off
REM ═══════════════════════════════════════════════════════════════════════════════
REM NOREN Backend Status Checker
REM ═══════════════════════════════════════════════════════════════════════════════

title Checking NOREN Backend Status

echo.
echo ╔══════════════════════════════════════════════════════════════╗
echo ║   NOREN BACKEND STATUS CHECKER                               ║
echo ╚══════════════════════════════════════════════════════════════╝
echo.

echo 🔍 Checking backend services...
echo.

REM Check if curl is available
where curl >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ⚠️  curl not found, using PowerShell...
    echo.
    powershell -Command "try { $response = Invoke-WebRequest -Uri 'https://noren-iqk3.onrender.com/api/health' -TimeoutSec 10; Write-Host '✅ Backend is ONLINE'; Write-Host ''; Write-Host 'Response:' $response.Content } catch { Write-Host '❌ Backend is OFFLINE or RESTARTING'; Write-Host ''; Write-Host 'Error:' $_.Exception.Message }"
) else (
    echo Testing: https://noren-iqk3.onrender.com/api/health
    echo.
    curl -s -w "\n\nStatus Code: %%{http_code}\n" https://noren-iqk3.onrender.com/api/health
    echo.
    echo ──────────────────────────────────────────────────────────────
    echo.
    echo Testing: https://noren-iqk3.onrender.com/api/shipment-portal/couriers
    echo (Should return 401 if routes are loaded)
    echo.
    curl -s -w "\nStatus Code: %%{http_code}\n" https://noren-iqk3.onrender.com/api/shipment-portal/couriers
)

echo.
echo ══════════════════════════════════════════════════════════════
echo.
echo 📋 WHAT THE STATUS CODES MEAN:
echo.
echo ✅ 200 = Service is running perfectly
echo ✅ 401 = Service is running (authentication required)
echo ⚠️  404 = Routes not loaded yet (Render is deploying)
echo ❌ 503 = Backend is restarting (wait 2-3 minutes)
echo ❌ Timeout = Backend is sleeping (wait 30-60 seconds)
echo.
echo ══════════════════════════════════════════════════════════════
echo.
echo 💡 NEXT STEPS:
echo.
echo If you see 404 errors:
echo    → Render.com is still deploying your backend
echo    → Check: https://dashboard.render.com
echo    → Wait 2-5 minutes and try again
echo.
echo If backend is sleeping:
echo    → Free tier spins down after 15 min inactivity
echo    → First request wakes it up (takes 30-60 seconds)
echo    → Refresh your portal after 1 minute
echo.
echo If you need IMMEDIATE access:
echo    → Start local backend: cd backend ^&^& npm start
echo    → Edit shipment-portal/.env:
echo      VITE_API_BASE_URL=http://localhost:5000
echo.
pause
