@echo off
cd /d "%~dp0backend"
echo Setting up PostgreSQL schema...
python setup_postgres.py
pause
