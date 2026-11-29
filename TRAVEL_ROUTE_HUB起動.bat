@echo off
chcp 65001 > nul
title TRAVEL ROUTE HUB
echo ========================================================
echo   TRAVEL ROUTE HUB を起動しています...
echo   ブラウザが自動的に開くまで数秒お待ちください...
echo ========================================================
echo.
cd /d "%~dp0"
if not exist "node_modules" (
  echo 依存パッケージをインストールしています...
  call npm install
)
echo.
echo ※この画面を閉じるとサイトも停止します。開いたままご利用ください。
echo.
call npm run dev -- --port 5180 --open
echo.
echo サーバーが停止しました。
pause
