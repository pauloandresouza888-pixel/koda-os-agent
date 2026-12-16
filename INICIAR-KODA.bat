@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title KODA OS Agent - Iniciando no Windows

echo ====================================================
echo   KODA OS Agent - Inicializador Automatico Windows
echo ====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERRO] Node.js nao encontrado.
  echo Instale a versao LTS em: https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [OK] Arquivo .env criado a partir de .env.example
  )
)

where docker >nul 2>nul
if %errorlevel% equ 0 (
  echo [1/4] Subindo banco PostgreSQL via Docker...
  docker compose up -d >nul 2>nul
  if %errorlevel% neq 0 (
    echo [AVISO] Nao foi possivel subir o Docker. Certifique-se de que o Docker Desktop
    echo         esta aberto ou que voce tem um PostgreSQL rodando em 127.0.0.1:5432.
  ) else (
    timeout /t 3 /nobreak >nul
  )
) else (
  echo [1/4] Docker nao detectado - usando PostgreSQL local configurado no .env
)

if not exist "node_modules" (
  echo [2/4] Instalando dependencias do projeto pela primeira vez...
  call npm install
  if %errorlevel% neq 0 (
    echo [ERRO] Falha no npm install.
    pause
    exit /b 1
  )
) else (
  echo [2/4] Dependencias ja instaladas.
)

echo [3/4] Atualizando tabelas do banco de dados...
call npx drizzle-kit push --force
if %errorlevel% neq 0 (
  echo [AVISO] Nao foi possivel conectar ao PostgreSQL ainda. Verifique o .env e o banco.
)

echo [4/4] Iniciando servidor KODA em http://127.0.0.1:3000 ...
start "KODA Servidor" cmd /k "cd /d \"%~dp0\" && npm run dev"
timeout /t 5 /nobreak >nul

set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"

if defined BROWSER (
  start "" "%BROWSER%" --app="http://127.0.0.1:3000" --window-size=1360,860
) else (
  start "" "http://127.0.0.1:3000"
)

echo.
echo [PRONTO] O KODA foi aberto! Mantenha a janela 'KODA Servidor' aberta enquanto usa.
echo          Para conectar a Ponte Local, abra 'Ponte do PC' dentro do app.
pause
