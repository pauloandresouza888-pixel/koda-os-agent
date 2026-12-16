@echo off
chcp 65001 >nul
setlocal
title KODA AI - App Windows

set "KODA_URL=http://127.0.0.1:3000"
if not "%~1"=="" set "KODA_URL=%~1"

if exist "%~dp0koda_bridge.py" (
  start "KODA Ponte Local" cmd /k python "%~dp0koda_bridge.py"
) else if exist "%USERPROFILE%\Koda\koda_bridge.py" (
  start "KODA Ponte Local" cmd /k python "%USERPROFILE%\Koda\koda_bridge.py"
)

set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"

if defined BROWSER (
  start "" "%BROWSER%" --app="%KODA_URL%" --window-size=1360,860
) else (
  start "" "%KODA_URL%"
)
