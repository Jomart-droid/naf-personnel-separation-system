@echo off
cd /d %~dp0
if not exist .env (
  echo Missing backend\.env. Copy .env.production.example to .env and edit it first.
  pause
  exit /b 1
)
python -m pip install -r requirements.txt
python create_postgres_schema.py
python -m gunicorn -c gunicorn_conf.py main:app
