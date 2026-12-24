@echo off
rem Run Compass as the Windows app, straight from this folder, with the overlay on top of Remnant 2.
rem Uses the same progress.json as the browser version (start.bat): use one or the other, not both at once.
rem   Ctrl+Shift+K  the map: around you, the whole area, off
rem   Ctrl+Shift+O  show / hide the overlay      Ctrl+Shift+M  mouse mode (scroll, drag it)
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo First start: installing the app part ^(Electron^)...
  call npm install --no-save electron@45.6.1 && node node_modules\electron\install.js
)
set RUN_COMPASS_PROGRESS=%~dp0progress.json
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0desktop\main.js"
