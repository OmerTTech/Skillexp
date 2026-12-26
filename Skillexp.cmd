@echo off
rem Starts Skillexp and opens it in the browser. Keep the window open while you use the app.
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist dist\index.html call npm run build
if errorlevel 1 pause & exit /b 1
start "" http://localhost:4870
node server/index.ts
pause
