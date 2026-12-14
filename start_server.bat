@echo off
rem UNC paths are not supported as cmd's cwd; pushd maps them to a temp drive
pushd "%~dp0"
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:8901/index.html"
npx --yes http-server -p 8901 -c-1
popd
