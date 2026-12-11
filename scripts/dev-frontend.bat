@echo off
REM Local frontend for run.bat. Points Vite at the local FastAPI process.
setlocal
cd /d "%~dp0.."

if not exist "node_modules" (
    echo [frontend] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [error] npm install failed.
        pause
        exit /b 1
    )
)

set "VITE_API_URL=http://localhost:8000"
echo [frontend] http://localhost:5173
call npm run dev
endlocal
