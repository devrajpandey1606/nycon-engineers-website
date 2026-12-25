@echo off
title Nycon Engineers - Fullstack Lift Server (Service Before Self)
color 0b
echo =========================================================================
echo   NYCON ENGINEERS - LIFT & ELEVATOR SYSTEMS
echo   Motto: Service Before Self
echo   Theme: Coastal Beach & Oceanic Breeze
echo   Starting local fullstack web server & REST API...
echo =========================================================================
echo.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
