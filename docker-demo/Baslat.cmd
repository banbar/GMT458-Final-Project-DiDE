@echo off
setlocal
cd /d "%~dp0"
if not exist "..\Dockerfile" goto :wrong_folder
if not exist "..\docs\initial_setup\1_database_tables.sql" goto :wrong_folder
if not exist "..\tests\test_beytepe_export.py" goto :wrong_folder

echo DiDE ve PostGIS baslatiliyor...
docker compose -f compose.yaml up -d --build --wait web
if errorlevel 1 goto :startup_error

echo Canli Beytepe GeoJSON testi calisiyor...
docker compose -f compose.yaml run --rm verify
if errorlevel 1 goto :test_error

echo.
echo DiDE hazir: http://127.0.0.1:3001
pause
exit /b 0

:wrong_folder
echo docker-demo klasorunu Belgeler'deki proje klasorunun icine kopyala.
echo docker-demo ve Dockerfile ayni klasorde gorunmeli.
goto :failed

:startup_error
echo Docker Desktop acik mi kontrol et. Baslatma kayitlari:
docker compose -f compose.yaml logs --tail=20 db web
goto :failed

:test_error
echo Test basarisiz. Yukaridaki hata mesajini kontrol et.

:failed
pause
exit /b 1
