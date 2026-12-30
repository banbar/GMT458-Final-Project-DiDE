@echo off
setlocal
title BlindSpot - JMeter Yerel Performans Testi
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node bulunamadi. Node kurulumu olan yeni bir terminalden tekrar deneyin.
  pause
  exit /b 1
)
node "%~dp0run-jmeter.js"
echo.
echo Sifre, token veya .env paylasmayin. Yalnizca SONUC satirlarini gonderin.
pause
