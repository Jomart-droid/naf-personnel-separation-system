@echo off
title NAF Personnel Separation API - Backend
setlocal
cd /d "%~dp0backend"
if not exist .venv (
  python -m venv .venv
)
call .venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
echo.
echo Backend starting on all network interfaces: http://0.0.0.0:5000
echo On this PC open: http://localhost:5000/docs
echo On another system, open: http://YOUR-PC-IP:5000/docs
echo.
python create_postgres_schema.py
if errorlevel 1 goto fail
python -m uvicorn main:app --host 0.0.0.0 --port 5000 --reload
pause
exit /b 0
:fail
echo.
echo PostgreSQL startup failed. Start PostgreSQL and verify backend\.env DATABASE_URL.
pause
exit /b 1
