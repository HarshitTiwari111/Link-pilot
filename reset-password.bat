@echo off
title LinkPilot - reset password
cd /d "%~dp0server"

echo ==== LinkPilot users ====
node scripts\reset-password.js
echo.
set /p LPUSER=Username jiska password badalna hai:
set /p LPPASS=Naya password (kam se kam 8 characters):
echo.
node scripts\reset-password.js "%LPUSER%" "%LPPASS%"
echo.
echo Agar login abhi bhi "Too many login attempts" bole, to LinkPilot ki kaali window band karke start.bat dobara chalao.
pause
