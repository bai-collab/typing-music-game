@echo off
rem Classroom connection test launcher. Keep this file ASCII-only (cmd mis-parses multibyte lines under chcp 65001).
rem All guidance text is printed by Node (server.mjs).
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "server.mjs" (
  echo server.mjs not found. If this folder is still inside a zip file, extract it first.
  pause
  exit /b 1
)
where node >nul 2>nul
rem Only when Node.js is not installed: use the copy in the "node" subfolder, if any.
if errorlevel 1 if exist "%~dp0node\node.exe" set "PATH=%~dp0node;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Please install Node.js 22 LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 22) { console.log('Node \u7248\u672c\u592a\u820a\u3002\u8acb\u5b89\u88dd Node.js 22 \u4ee5\u4e0a\uff08https://nodejs.org/ \u9078 LTS \u7248\uff09\uff0c\u518d\u96d9\u64ca\u4e00\u6b21\u3002'); process.exit(1); }"
if errorlevel 1 (
  pause
  exit /b 1
)
node server.mjs
pause
