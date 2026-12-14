@echo off
setlocal
set "box=%~dp0..\.work\dos\box\dosbox-staging-v0.82.2\dosbox.exe"
if exist "%box%" goto run
set "box=dosbox.exe"
where dosbox.exe >nul 2>nul
if errorlevel 1 (
    echo DOSBox not found. See README.md.
    pause
    exit /b 1
)
:run
"%box%" -conf "%~dp0ega.conf" "%~dp0bin\KIK286.COM" -exit
