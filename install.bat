@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing: get the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
node install.mjs %*
pause
