@echo off
echo Running backend compile check...
python -m compileall backend
if errorlevel 1 exit /b 1

echo Checking backend app import...
cd backend
python -c "from main import app; print('Backend import OK. Routes:', len(app.routes))"
if errorlevel 1 exit /b 1
cd ..

echo Clean production checks complete.
pause
