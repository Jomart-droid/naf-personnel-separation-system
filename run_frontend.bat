@echo off
title NAF Personnel Separation Portal - Frontend
setlocal
cd /d "%~dp0frontend"
npm install
echo.
echo Frontend starting on all network interfaces.
echo On this PC open: http://localhost:5173
echo On another system, open: http://YOUR-PC-IP:5173
echo API is auto-detected from the same hostname on port 5000.
echo.
npm run dev -- --host 0.0.0.0
pause
