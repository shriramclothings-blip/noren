@echo off
REM ═══════════════════════════════════════════════════════════════════════════════
REM NOREN Shipment Portal - Start with LOCAL Backend
REM ═══════════════════════════════════════════════════════════════════════════════

title NOREN - Starting Local Backend + Shipment Portal

cls
echo.
echo ╔══════════════════════════════════════════════════════════════╗
echo ║   NOREN SHIPMENT PORTAL - LOCAL DEVELOPMENT MODE             ║
echo ╚══════════════════════════════════════════════════════════════╝
echo.

echo 🔧 This will start:
echo    1. Local Backend API (Port 5000)
echo    2. Shipment Portal (Port 5174) 
echo.
echo ✅ Shipment routes AVAILABLE locally
echo ⚠️  Production backend still deploying...
echo.

REM Check Node.js
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ Node.js not found! Install from https://nodejs.org
    pause
    exit /b 1
)

echo ✅ Node.js detected
echo.

REM Configure portal for local backend
cd /d "%~dp0shipment-portal"
if exist ".env" (
    copy .env .env.production.backup >nul 2>&1
)
copy .env.local .env >nul 2>&1
echo ✅ Configured for local backend
echo.

cd /d "%~dp0"

echo ══════════════════════════════════════════════════════════════
echo 🚀 STARTING SERVICES...
echo ══════════════════════════════════════════════════════════════
echo.

REM Start Backend in new window
echo 🔧 Starting Backend API...
start "NOREN Backend API (Port 5000)" cmd /k "cd /d "%~dp0backend" && echo. && echo ╔══════════════════════════════════════════════════╗ && echo ║   NOREN BACKEND API SERVER                       ║ && echo ╚══════════════════════════════════════════════════╝ && echo. && echo Starting on http://localhost:5000 && echo. && npm start"
timeout /t 5 /nobreak >nul

REM Start Shipment Portal in new window  
echo 📦 Starting Shipment Portal...
start "NOREN Shipment Portal (Port 5174)" cmd /k "cd /d "%~dp0shipment-portal" && echo. && echo ╔══════════════════════════════════════════════════╗ && echo ║   NOREN SHIPMENT PORTAL                          ║ && echo ╚══════════════════════════════════════════════════╝ && echo. && echo Starting on http://localhost:5174 && echo. && npm run dev"

echo.
echo ══════════════════════════════════════════════════════════════
echo ✅ SERVICES STARTING IN SEPARATE WINDOWS
echo ══════════════════════════════════════════════════════════════
echo.
echo 📍 Backend API:      http://localhost:5000
echo 📍 Shipment Portal:  http://localhost:5174
echo.
echo ⏱️  Wait 15-20 seconds for services to fully start
echo.
echo 🌐 Once ready, open: http://localhost:5174
echo.
echo ══════════════════════════════════════════════════════════════
echo.
echo 💡 TIPS:
echo    • Backend window shows API logs
echo    • Portal window shows dev server logs
echo    • Close windows to stop services
echo    • All shipment routes work on local backend
echo.
echo ══════════════════════════════════════════════════════════════
echo.

REM Wait a bit and try to open browser
timeout /t 15 /nobreak >nul
start http://localhost:5174

echo ✅ Portal should open in browser
echo.
echo Press any key to close this window (services keep running)
pause >nul
