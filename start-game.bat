@echo off
chcp 65001 >nul
title AETHER ARENA - Dev Server
cd /d "%~dp0"

echo ========================================
echo    AETHER ARENA - 3D Combat Launcher
echo ========================================
echo.

if not exist "node_modules" (
  echo [1/2] Dang cai dat thu vien npm install...
  call npm install
  if errorlevel 1 (
    echo [LOI] Khong the cai dat thu vien!
    pause
    exit /b 1
  )
)

echo [2/2] Dang khoi dong server va mo trinh duyet...
echo Nhan Ctrl+C de dung server.
echo.
call npm run dev -- --open

if errorlevel 1 (
  echo [LOI] Server bi dung dot ngot!
  pause
)

