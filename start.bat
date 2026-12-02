@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo ================================
echo  면접 스터디 로컬 사이트 실행
echo ================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo 패키지를 설치합니다...
  call npm install
)

echo 서버 시작: http://localhost:3000
echo 종료하려면 이 창에서 Ctrl + C 를 누르세요.
echo.

start "" "http://localhost:3000"
node server.js
