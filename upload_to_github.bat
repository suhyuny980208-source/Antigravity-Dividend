@echo off
chcp 65001 > nul
echo ========================================================
echo       GitHub 배포 도우미 (Dividend Checker)
echo ========================================================
echo.

:: 1. Git 설치 확인
where git >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Git이 설치되어 있지 않습니다.
    echo https://git-scm.com/download/win 에서 Git을 먼저 설치해주세요.
    pause
    exit /b
)

:: 2. 저장소 초기화
if not exist .git (
    echo [INFO] 로컬 Git 저장소를 초기화합니다...
    git init
) else (
    echo [INFO] 이미 Git 저장소가 존재합니다.
)

:: 3. Git 설정 (SSL 오류 해결 및 사용자 설정)
echo [INFO] Git 설정을 적용합니다 (SSL 검증 해제)...
git config http.sslVerify false
git config user.email "user@dividend-checker.local"
git config user.name "Dividend Checker User"

:: 4. 파일 추가 및 커밋
echo [INFO] 모든 파일을 스테이징합니다...
git add .
git commit -m "Initial commit"

:: 5. 원격 저장소 연결
set REPO_URL=https://github.com/suhyuny980208-source/Antigravity-Dividend.git
echo [INFO] 원격 저장소(%REPO_URL%)를 연결합니다...

git remote remove origin 2>nul
git remote add origin %REPO_URL%

:: 6. 푸시
echo [INFO] GitHub로 코드를 업로드(Push)합니다...
echo [INFO] 로그인 창이 뜨면 로그인을 완료해주세요.
git branch -M main
git push -u origin main

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] 업로드에 실패했습니다.
    echo 1. 인터넷 연결을 확인해주세요.
    echo 2. 회사망/공용망인 경우 방화벽 문제일 수 있습니다.
) else (
    echo.
    echo [SUCCESS] 성공적으로 업로드되었습니다!
)

pause
