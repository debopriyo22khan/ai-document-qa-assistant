@echo off
rem Double-click to start the AI Document Q&A Assistant.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-app.ps1"
