@echo off
title Pagoda Management Web (ប្រព័ន្ធគ្រប់គ្រងវត្តអារាម)
cd /d "%~dp0"

echo ==============================================================
echo   Pagoda Management Web - Starting on http://localhost:3080
echo   Default Admin Passcode: 1234
echo ==============================================================

start "" http://localhost:3080
node server.js
pause
