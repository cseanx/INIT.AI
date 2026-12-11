@echo off
REM Local backend for run.bat. Safe by default: a local SQLite database,
REM not the production Neon URL in backend/.env.
setlocal
cd /d "%~dp0..\backend"

set "DATABASE_URL=sqlite:///./local.db"
set "CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173"
set "PYTHONUNBUFFERED=1"

set "PYTHON=.venv\Scripts\python.exe"
if not exist "%PYTHON%" (
    echo [error] backend\.venv is missing.
    echo Run run.bat from the repository root to create it.
    pause
    exit /b 1
)

echo [backend] Initializing local SQLite database...
"%PYTHON%" -m app.db.seed
if errorlevel 1 (
    echo [error] Could not initialize the local database.
    pause
    exit /b 1
)

echo [backend] http://localhost:8000  ^(docs: /docs^)
"%PYTHON%" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
endlocal
