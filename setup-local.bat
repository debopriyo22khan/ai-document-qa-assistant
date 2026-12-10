@echo off
rem Double-click to set up the AI Document Q&A Assistant on this PC.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-local.ps1"
