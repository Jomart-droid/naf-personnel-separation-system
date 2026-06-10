@echo off
setlocal
cd /d "%~dp0backend"
echo Repairing initial staff logins in the configured PostgreSQL database...
python reset_staff_logins.py
echo.
echo Verifying staff logins...
python verify_staff_logins.py
echo.
echo Done. Restart backend after this.
pause
