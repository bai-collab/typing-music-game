@echo off
rem Boss battle test run: computers that open /auto play by themselves (no scores saved). Keep this file ASCII-only (cmd mis-parses multibyte lines under chcp 65001).
rem Guidance text is printed by Node (boss\server.mjs); without Node, PowerShell prints the Chinese message.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "boss\server.mjs" (
  echo boss\server.mjs not found. If this folder is still inside a zip file, extract it first.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Write-Host ([regex]::Unescape('\u627e\u4e0d\u5230 Node\u002ejs\uff0c\u5927\u9b54\u738b\u6253\u4e0d\u958b\u3002\n\u8acb\u5230 https://nodejs\u002eorg/ \u4e0b\u8f09 LTS \u7248\uff0822 \u4ee5\u4e0a\uff09\u5b89\u88dd\uff0c\u4e00\u8def\u6309\u300c\u4e0b\u4e00\u6b65\u300d\u3002\n\u88dd\u597d\u5f8c\uff0c\u518d\u96d9\u64ca\u9019\u500b\u6a94\u6848\u4e00\u6b21\u3002'))"
  pause
  exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 22) { console.log('Node \u7248\u672c\u592a\u820a\u3002\u8acb\u5b89\u88dd Node.js 22 \u4ee5\u4e0a\uff08https://nodejs.org/ \u9078 LTS \u7248\uff09\uff0c\u518d\u96d9\u64ca\u4e00\u6b21\u3002'); process.exit(1); }"
if errorlevel 1 (
  pause
  exit /b 1
)
node boss\server.mjs --class --auto
pause
