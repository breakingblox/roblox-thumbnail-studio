@echo off
rem Thumbnail Studio for Windows: double-click this file to start the studio.
rem It runs the studio on this computer and opens it in your browser. It doesn't install or download anything.
rem To stop the studio, close this window.
title Thumbnail Studio
cd /d "%~dp0"

if not exist "src\server.ts" goto notunzipped

node -e "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)" >nul 2>nul
if errorlevel 1 goto nonode

node src\server.ts --open
echo.
pause
exit /b

:nonode
echo.
echo   Thumbnail Studio needs Node.js, version 22.18 or newer.
echo   Opening nodejs.org now: download the LTS version and install it.
echo   Then double-click Start-Windows again. If you just installed it, restart your computer first.
echo.
start "" https://nodejs.org
pause
exit /b

:notunzipped
echo.
echo   Unzip the whole studio first: right-click the ZIP file and choose Extract All.
echo   Then open the unzipped folder and double-click Start-Windows there.
echo.
pause
