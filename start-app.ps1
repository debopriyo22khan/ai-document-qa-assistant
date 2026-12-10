# Starts the app at http://localhost:3000 and opens it in your browser. Ctrl+C to stop.
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectDir
$ToolsDir = Join-Path (Split-Path -Parent $ProjectDir) "_tools"
$portable = Get-ChildItem (Join-Path $ToolsDir "node-v22*-win-x64") -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
if ($portable) { $env:Path = "$($portable.FullName);$env:Path" }
$env:npm_config_cache = Join-Path $ToolsDir "npm-cache"
$env:NEXT_TELEMETRY_DISABLED = "1"
if (-not (Test-Path (Join-Path $ProjectDir "node_modules"))) {
    Write-Host "Run setup-local.bat first." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1
}
if (-not (Test-Path (Join-Path $ProjectDir "data\index.json"))) {
    Write-Host "No index yet - building it (npm run ingest)..." -ForegroundColor Yellow
    npm run ingest
}
Start-Job { Start-Sleep -Seconds 8; Start-Process "http://localhost:3000" } | Out-Null
Write-Host "Starting on http://localhost:3000  (Ctrl+C to stop)" -ForegroundColor Green
npm run dev
