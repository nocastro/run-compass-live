@echo off
if not exist "%~dp0app\RunCompass.bat" (echo Run install.bat first. & pause & exit /b 1)
call "%~dp0app\RunCompass.bat"
