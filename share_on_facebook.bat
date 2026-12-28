@echo off
chcp 65001 >nul
title Share Pagoda Website on Facebook (Online Public HTTPS Link)
cd /d "%~dp0"

echo ======================================================================
echo   Pagoda Web - Public HTTPS Link for Facebook
echo ======================================================================
echo.
if exist "bin\cloudflared.exe" (
    echo [OK] Starting Cloudflare Tunnel for http://localhost:3080 ...
    echo Copy the https://....trycloudflare.com link below,
    echo then paste it into: Admin -^> Logo ^& Pagoda Info -^> Public Domain URL
    echo.
    "bin\cloudflared.exe" tunnel --url http://localhost:3080
    pause
    exit /b 0
)

where cloudflared >nul 2>&1
if %errorlevel% equ 0 (
    cloudflared tunnel --url http://localhost:3080
    pause
    exit /b 0
)

echo [ERROR] cloudflared.exe not found in bin\cloudflared.exe
pause
