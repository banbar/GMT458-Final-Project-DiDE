@echo off
setlocal
cd /d "%~dp0"
title DiDE BlindSpot - Demo
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not on PATH.
  echo Install Node.js LTS from https://nodejs.org then reopen this file.
  pause
  exit /b 1
)
echo Installing project dependencies. Internet connection required.
call npm.cmd ci
if errorlevel 1 (
  echo Installation failed. Send the error screen to get help.
  pause
  exit /b 1
)
echo.
echo Open http://localhost:3000/blindspot.html in your browser.
echo DEMO: synthetic data only; changes disappear when the server stops.
echo Keep this window open. Press Ctrl+C to stop.
call npm.cmd run demo:blindspot
pause
