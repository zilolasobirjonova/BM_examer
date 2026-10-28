@echo off
rem BM Examer serverlarini (8000 va 5173 portlar) to'xtatadi.
title BM Examer - to'xtatish
echo.
echo  BM Examer to'xtatilmoqda...
for %%P in (8000 5173) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P " ^| findstr LISTENING') do (
    taskkill /PID %%A /F >nul 2>&1
  )
)
echo  To'xtatildi.
timeout /t 3 >nul
