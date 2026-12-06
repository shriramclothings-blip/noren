@echo off
REM ═══════════════════════════════════════════════════════════════════════════════
REM NOREN Complete System Startup - Backend + Frontend + Shipment Portal
REM ═══════════════════════════════════════════════════════════════════════════════

title NOREN - Starting All Services

echo.
echo ╔══════════════════════════════════════════════════════════════╗
echo ║   NOREN E-COMMERCE PLATFORM - SYSTEM STARTUP                 ║
echo ╚══════════════════════════════════════════════════════════════╝
echo.

echo 📋 Starting services in order:
echo    1. Backend API Server (Port 5000)
echo    2. Main Frontend (Port 5173)
echo    3. Shipment Portal (Port 5174)
echo.

REM Check if Node.js is installed
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ ERROR: Node.js is not installed!
    echo Please install Node.js from: https://nodejs.org
    pause
    exit /b 1
)

echo ✅ Node.js detected: 
node --version
echo.
echo ══════════════════════════════════════════════════════════════
echo.

REM Start Backend in new window
echo 🔧 Starting Backend API Server...
start "NOREN Backend (Port 5000)" cmd /k "cd /d "%~dp0backend" && npm start"
timeout /t 3 /nobreak >nul

REM Start Frontend in new window
echo 🎨 Starting Main Frontend...
start "NOREN Frontend (Port 5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"
timeout /t 2 /nobreak >nul

REM Start Shipment Portal in new window
echo 📦 Starting Shipment Portal...
start "NOREN Shipment Portal (Port 5174)" cmd /k "cd /d "%~dp0shipment-portal" && npm run dev"

echo.
echo ══════════════════════════════════════════════════════════════
echo ✅ ALL SERVICES STARTED!
echo ══════════════════════════════════════════════════════════════
echo.
echo 📍 Backend API:      http://localhost:5000
echo 📍 Main Website:     http://localhost:5173
echo 📍 Shipment Portal:  http://localhost:5174
echo.
echo ⚠️  Note: Wait 10-15 seconds for all services to fully start
echo.
echo 💡 Tip: Keep this window open to monitor all services
echo     Close individual windows to stop specific services
echo.
pause
