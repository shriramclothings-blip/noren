@echo off
REM ═══════════════════════════════════════════════════════════════════════════════
REM NOREN Shipment & Logistics Portal - Startup Script
REM ═══════════════════════════════════════════════════════════════════════════════

title NOREN Shipment Portal

echo.
echo ╔══════════════════════════════════════════════════════════════╗
echo ║   NOREN SHIPMENT ^& LOGISTICS PORTAL                          ║
echo ║   Starting Development Server...                             ║
echo ╚══════════════════════════════════════════════════════════════╝
echo.

REM Check if Node.js is installed
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ ERROR: Node.js is not installed!
    echo.
    echo Please install Node.js from: https://nodejs.org
    echo Recommended version: 20.x LTS
    pause
    exit /b 1
)

echo ✅ Node.js detected: 
node --version
echo.

REM Navigate to shipment-portal directory
cd /d "%~dp0shipment-portal"

REM Check if node_modules exists
if not exist "node_modules\" (
    echo 📦 Installing dependencies...
    echo This may take a few minutes on first run...
    echo.
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo ❌ Failed to install dependencies!
        pause
        exit /b 1
    )
    echo.
    echo ✅ Dependencies installed successfully!
    echo.
)

REM Check if .env file exists
if not exist ".env" (
    echo ⚠️  WARNING: .env file not found!
    echo Creating from .env.example...
    copy .env.example .env >nul
    echo ✅ Created .env file
    echo.
)

echo ══════════════════════════════════════════════════════════════
echo 🚀 Starting Shipment Portal...
echo ══════════════════════════════════════════════════════════════
echo.
echo 📍 Backend API: https://noren-iqk3.onrender.com
echo 📍 Portal will open at: http://localhost:5174
echo.
echo Press Ctrl+C to stop the server
echo ══════════════════════════════════════════════════════════════
echo.

REM Start the development server
call npm run dev

REM If npm run dev exits
echo.
echo Portal server stopped.
pause
