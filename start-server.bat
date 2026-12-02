@echo off
cd /d "%~dp0"
start "" "http://localhost:8901/index.html"
npx --yes http-server -p 8901 -c-1
