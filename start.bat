@echo off
chcp 65001 >nul
title Shadowbound Minecraft Bot
cd /d "%~dp0"

if not exist "node_modules" (
    echo [BILGI] Gerekli paketler yukleniyor...
    call npm install
    if errorlevel 1 (
        echo [HATA] Paket kurulumu basarisiz oldu!
        pause
        exit /b 1
    )
)

echo [BASLATILIYOR] Shadowbound Minecraft Bot aciliyor...
node index.js

echo.
echo [BITTI] Bot kapandi. Cikmak icin bir tusa basin...
pause >nul
