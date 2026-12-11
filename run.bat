@echo off
setlocal
title INIT.AI - Local Dev

REM One-click local development:
REM   * FastAPI backend  -> http://localhost:8000  (docs at /docs)
REM   * Vite frontend    -> http://localhost:5173  (opens automatically)
REM
REM The backend uses a local SQLite database (backend/local.db), not the
REM production URL in backend/.env. The frontend is pointed at the local API.
REM Both services run in their own console windows; close a window to stop it.

cd /d "%~dp0"

echo.
echo   INIT.AI - starting local stack
echo   ------------------------------------------------
echo   API : http://localhost:8000  (docs: /docs)
echo   Web : http://localhost:5173
echo.

if not exist "package.json" (
    echo [error] package.json not found. Run this file from the repository root.
    pause
    exit /b 1
)

if not exist "backend\app\main.py" (
    echo [error] backend\app\main.py not found.
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [error] Node.js / npm was not found on PATH.
    echo Install Node.js 20+ and try again.
    pause
    exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
    where python >nul 2>&1
    if errorlevel 1 (
        echo [error] Python was not found on PATH.
        echo Install Python 3.12+ and try again.
        pause
        exit /b 1
    )
    echo [setup] Creating backend virtual environment...
    python -m venv "backend\.venv"
    if errorlevel 1 (
        echo [error] Could not create backend\.venv.
        pause
        exit /b 1
    )
    echo [setup] Installing backend dependencies...
    "backend\.venv\Scripts\python.exe" -m pip install -r "backend\requirements.txt"
    if errorlevel 1 (
        echo [error] Backend dependency install failed.
        pause
        exit /b 1
    )
)

echo [1/3] Starting FastAPI backend...
start "INIT.AI API" /D "%~dp0" cmd /k "call scripts\dev-backend.bat"

echo [2/3] Starting Vite frontend...
start "INIT.AI Web" /D "%~dp0" cmd /k "call scripts\dev-frontend.bat"

echo [3/3] Opening the app in your browser...
timeout /t 6 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Both services launched. Close their console windows to stop them.
echo (This window can be closed.)
endlocal
