$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$TravelRoot = Split-Path -Parent $PSScriptRoot
Set-Location $TravelRoot

$LogDir = Join-Path $TravelRoot "logs"
if (!(Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir | Out-Null
}
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$LogFile = Join-Path $LogDir "monthly_road_update_$Stamp.log"

Start-Transcript -Path $LogFile -Append | Out-Null

try {
    Write-Host "=====================================================" -ForegroundColor Cyan
    Write-Host " TRAVEL ROUTE HUB｜月次 実道路DB自動更新バッチ開始" -ForegroundColor Cyan
    Write-Host " 開始時刻: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Cyan
    Write-Host "=====================================================" -ForegroundColor Cyan

    Write-Host "`n[1/5] 最新の大会・都市・駅データを抽出中..." -ForegroundColor Yellow
    py -3 scripts/export_osrm_targets.py
    if ($LASTEXITCODE -ne 0) { throw "export_osrm_targets.py に失敗しました" }

    Write-Host "`n[2/5] WSL2 (Ubuntu-22.04) で日本全土OSM実道路計算を実行中 (約10〜15分)..." -ForegroundColor Yellow
    wsl -d Ubuntu-22.04 -- bash -c "tr -d '\r' < /mnt/d/AI-System/ブログサイト/Travel/scripts/wsl_monthly_graphhopper.sh | bash"
    if ($LASTEXITCODE -ne 0) { throw "WSL2 GraphHopper計算に失敗しました" }

    Write-Host "`n[3/5] 計算結果を roadGraph.json と osrmPrecomputed.json へ取り込み中..." -ForegroundColor Yellow
    py -3 scripts/apply_osrm_results.py (Join-Path $TravelRoot "osrm_precomputed.json")
    if ($LASTEXITCODE -ne 0) { throw "apply_osrm_results.py に失敗しました" }
    Remove-Item (Join-Path $TravelRoot "osrm_precomputed.json") -ErrorAction SilentlyContinue

    Write-Host "`n[4/5] RTX 3080 GPU検証 ＆ プロダクションビルド実行中..." -ForegroundColor Yellow
    py -3 scripts/verify_db_gpu.py
    if ($LASTEXITCODE -ne 0) { throw "verify_db_gpu.py に失敗しました" }
    py -3 scripts/verify_rail_graph_gpu.py
    if ($LASTEXITCODE -ne 0) { throw "verify_rail_graph_gpu.py に失敗しました" }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build に失敗しました" }

    Write-Host "`n[5/5] GitHub へ自動コミット＆プッシュ中..." -ForegroundColor Yellow
    git checkout -- public/sales-calendar.ics
    git fetch origin main
    git add scripts/osrm_targets.json src/data/roadGraph.json src/data/osrmPrecomputed.json public/data/road-chunks
    $diffStatus = git diff --cached --name-only
    if ($diffStatus) {
        $ymd = Get-Date -Format "yyyy-MM-dd"
        git commit -m "chore: 自動更新 日本全国実道路DB ($ymd)"
        git rebase origin/main
        git push origin main
        if ($LASTEXITCODE -ne 0) { throw "git push に失敗しました" }
        Write-Host "✅ GitHub へプッシュ完了！数分以内に本番サイトへ自動反映されます。" -ForegroundColor Green
    } else {
        Write-Host "ℹ️ 前回からデータ変更がなかったためプッシュはスキップしました。" -ForegroundColor Gray
    }

    Write-Host "`n🎉 月次実道路DB自動更新が正常終了しました！" -ForegroundColor Green
}
catch {
    Write-Host "`n❌ エラーが発生しました: $_" -ForegroundColor Red
    Write-Host "ログファイルを確認してください: $LogFile" -ForegroundColor Yellow
    Stop-Transcript | Out-Null
    exit 1
}

Stop-Transcript | Out-Null
exit 0
