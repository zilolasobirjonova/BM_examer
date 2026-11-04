@echo off
rem BM Examer - bitta bosish bilan ishga tushirish (backend 8000 + sayt 5173) va brauzerni ochish.
title BM Examer - ishga tushirish
cd /d "%~dp0"
set "ROOT=%~dp0"
rem Test paytida oynadan chiqish limiti: 3 (telefonda ekran qulflanishi yoki qo'ng'iroq 1-2 marta sanalsa ham test tugamasin).
set "EXAM_LEAVE_LIMIT=3"

echo.
echo  BM Examer ishga tushmoqda... (1-2 daqiqa kutishingiz mumkin)
echo.

rem --- Backend (8000) ---
netstat -ano | findstr ":8000 " | findstr LISTENING >nul
if errorlevel 1 (
  echo  [1/3] Backend ishga tushirilmoqda...
  start "BM Examer - Backend (yopmang)" /min cmd /c "cd /d "%ROOT%backend" && venv\Scripts\python.exe manage.py migrate --noinput && venv\Scripts\python.exe manage.py runserver 8000 --noreload"
) else (
  echo  [1/3] Backend allaqachon ishlayapti.
)

rem --- Sayt (5173): tayyor build bo'lmasa, avval qurib oladi ---
if not exist "%ROOT%frontend\dist\index.html" (
  echo  [2/3] Sayt birinchi marta quriladi, biroz kuting...
  pushd "%ROOT%frontend"
  set "VITE_API_URL=http://localhost:8000/api"
  call npm.cmd run build
  popd
) else (
  echo  [2/3] Sayt tayyor.
)

netstat -ano | findstr ":5173 " | findstr LISTENING >nul
if errorlevel 1 (
  start "BM Examer - Sayt (yopmang)" /min cmd /c "cd /d "%ROOT%frontend" && npx.cmd vite preview --port 5173 --strictPort --host 127.0.0.1"
) else (
  echo  Sayt allaqachon ishlayapti.
)

rem --- Tayyor bo'lishini kutish (eng ko'pi bilan ~90 soniya) ---
echo  [3/3] Tayyor bo'lishi kutilmoqda...
set /a TRIES=0
:wait
set /a TRIES+=1
powershell -NoProfile -Command "try { (Invoke-WebRequest http://127.0.0.1:5173 -UseBasicParsing -TimeoutSec 3).StatusCode | Out-Null; (Invoke-WebRequest http://127.0.0.1:8000/api/subjects/ -UseBasicParsing -TimeoutSec 3) | Out-Null; exit 0 } catch { if ($_.Exception.Response -ne $null) { exit 0 } else { exit 1 } }"
if errorlevel 1 (
  if %TRIES% LSS 30 (
    timeout /t 3 /nobreak >nul
    goto wait
  )
)

start "" "http://localhost:5173"
echo.
echo  Tayyor! Brauzer ochildi: http://localhost:5173
echo  Ishni tugatgach TO'XTATISH.bat ni bosing. Bu oynani yopishingiz mumkin.
echo.
timeout /t 6 >nul
