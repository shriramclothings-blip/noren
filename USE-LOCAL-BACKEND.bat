@echo off
REM ═══════════════════════════════════════════════════════════════════════════════
REM Switch Shipment Portal to use LOCAL Backend
REM ═══════════════════════════════════════════════════════════════════════════════

title Switch to Local Backend

echo.
echo ╔══════════════════════════════════════════════════════════════╗
echo ║   SWITCH TO LOCAL BACKEND CONFIGURATION                      ║
echo ╚══════════════════════════════════════════════════════════════╝
echo.

echo 🔧 This will configure the shipment portal to use:
echo    Backend: http://localhost:5000
echo.
echo ⚠️  Make sure your local backend is running!
echo    Run: cd backend ^&^& npm start
echo.

pause

cd /d "%~dp0shipment-portal"

echo.
echo 📝 Switching configuration...

REM Backup current .env
if exist ".env" (
    copy .env .env.production.backup >nul
    echo ✅ Backed up current .env to .env.production.backup
)

REM Copy local configuration
copy .env.local .env >nul
echo ✅ Activated local backend configuration

echo.
echo ══════════════════════════════════════════════════════════════
echo ✅ CONFIGURATION SWITCHED TO LOCAL BACKEND
echo ══════════════════════════════════════════════════════════════
echo.
echo 📋 New Settings:
echo    Backend API: http://localhost:5000
echo    Portal URL:  http://localhost:5174
echo.
echo 📌 IMPORTANT: Start your local backend first!
echo.
echo    1. Open new terminal
echo    2. cd backend
echo    3. npm start
echo    4. Wait for "Server running on port 5000"
echo    5. Then start the portal with START.BAT
echo.
echo ══════════════════════════════════════════════════════════════
echo.
echo 💡 To switch back to production backend later:
echo    Copy .env.production.backup to .env
echo.
pause
