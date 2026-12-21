@echo off
rem S-Studio local start: builds the textures on first run, then starts a local server.
cd /d "%~dp0"

if not exist "assets\manifest.json" (
  echo Erster Start: Texturen werden aus dem Resourcepack gebaut...
  python tools\build_assets.py
)

where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://127.0.0.1:5173/
  node tools\serve.js 5173
) else (
  start "" http://127.0.0.1:5173/
  python -m http.server 5173 --bind 127.0.0.1
)
