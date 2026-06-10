@echo off
setlocal
echo Creating/repairing initial staff accounts...
python reset_staff_logins.py
pause
