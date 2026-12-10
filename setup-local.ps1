# One-click local setup for the AI Document Q&A Assistant on Windows.
# - Uses your Node.js if it is version 20.9 or newer, otherwise downloads a portable
#   Node.js 22 LTS into ..\_tools (nothing is installed system-wide).
# - Installs the npm packages, runs the unit tests.
# - Asks for your OpenAI API key (hidden input) and saves it ONLY in .env.local,
#   which git ignores. The key is never printed or logged.
# - Builds the vector index from documents\ and optionally runs the eval set.
# Everything except the key is logged to setup-log.txt.

$ErrorActionPreference = "Continue"
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectDir
$ToolsDir = Join-Path (Split-Path -Parent $ProjectDir) "_tools"
$LogFile = Join-Path $ProjectDir "setup-log.txt"
"Setup started $(Get-Date -Format s)" | Set-Content -Path $LogFile -Encoding ASCII

function Log([string]$msg, [string]$color = "Gray") {
    Write-Host $msg -ForegroundColor $color
    Add-Content -Path $LogFile -Value $msg -Encoding ASCII
}
function Step([string]$msg) { Log ""; Log "==> $msg" "Cyan" }
function Fail([string]$msg) { Log ""; Log "SETUP STOPPED: $msg" "Red"; Read-Host "Press Enter to close"; exit 1 }
function Run([string]$label, [scriptblock]$cmd) {
    Log "   > $label" "DarkGray"
    & $cmd 2>&1 | ForEach-Object {
        $line = "$_"
        Write-Host "     $line"
        Add-Content -Path $LogFile -Value "     $line" -Encoding ASCII
    }
    return $LASTEXITCODE
}

Log "AI Document Q&A Assistant - local setup" "Green"
Log "Project folder: $ProjectDir"
New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
$env:npm_config_cache = Join-Path $ToolsDir "npm-cache"
$env:NEXT_TELEMETRY_DISABLED = "1"

# ------------------------------------------------------------------ Node.js
Step "1/6  Node.js"
function NodeMajorMinor {
    $v = & node -v 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $v) { return $null }
    $parts = $v.TrimStart("v").Split(".")
    return [double]("{0}.{1:D2}" -f [int]$parts[0], [int]$parts[1])
}
$portable = Get-ChildItem (Join-Path $ToolsDir "node-v22*-win-x64") -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
if ($portable) { $env:Path = "$($portable.FullName);$env:Path" }
$nv = NodeMajorMinor
if (-not $nv -or $nv -lt 20.09) {
    Log "   Node.js 20.9+ not found - downloading portable Node.js 22 LTS into $ToolsDir"
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $releases = Invoke-RestMethod "https://nodejs.org/dist/index.json"
        $rel = $releases | Where-Object { $_.version -like "v22.*" -and $_.lts } | Select-Object -First 1
        $name = "node-$($rel.version)-win-x64"
        $zip = Join-Path $ToolsDir "$name.zip"
        $ProgressPreference = "SilentlyContinue"
        Invoke-WebRequest "https://nodejs.org/dist/$($rel.version)/$name.zip" -OutFile $zip
        Expand-Archive $zip -DestinationPath $ToolsDir -Force
        Remove-Item $zip
        $env:Path = "$(Join-Path $ToolsDir $name);$env:Path"
    } catch { Fail "Could not download Node.js: $($_.Exception.Message)" }
    $nv = NodeMajorMinor
    if (-not $nv) { Fail "Node.js still not available." }
}
Log "   node $(& node -v), npm $(& npm -v)"

# ------------------------------------------------------------------ packages
Step "2/6  Installing npm packages (first time takes a minute or two)"
$code = Run "npm ci" { npm ci --no-audit --no-fund }
if ($code -ne 0) { Fail "npm ci failed - see the messages above." }

# ------------------------------------------------------------------ tests
Step "3/6  Unit tests (offline, no API key needed)"
$code = Run "npm test" { npm test }
if ($code -ne 0) { Fail "Unit tests failed." }

# ------------------------------------------------------------------ API key
Step "4/6  OpenAI API key"
$envFile = Join-Path $ProjectDir ".env.local"
$hasKey = (Test-Path $envFile) -and ((Get-Content $envFile -Raw) -match "(?m)^OPENAI_API_KEY=sk-(?!your-key)")
if ($hasKey) {
    Log "   .env.local already has a key - keeping it. (Delete .env.local to enter a new one.)"
} else {
    Log "   Create a key at https://platform.openai.com/api-keys (needs a little prepaid credit)." "Yellow"
    Log "   Paste it below and press Enter. Nothing shows while you paste - that is normal." "Yellow"
    $secure = Read-Host "   OPENAI_API_KEY" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim()
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    if (-not $key.StartsWith("sk-")) { Fail "That doesn't look like an OpenAI key (it should start with sk-). Run setup again." }
    $content = (Get-Content (Join-Path $ProjectDir ".env.example") -Raw) -replace "(?m)^OPENAI_API_KEY=.*$", "OPENAI_API_KEY=$key"
    [IO.File]::WriteAllText($envFile, $content, (New-Object Text.UTF8Encoding $false))
    $key = $null
    Log "   Saved to .env.local (git-ignored)." "Green"
}

# ------------------------------------------------------------------ index
Step "5/6  Building the vector index from documents\"
$code = Run "npm run ingest" { npm run ingest }
if ($code -ne 0) {
    Fail ("Index build failed. 401 = wrong key (delete .env.local and run setup again); " +
          "429 = no credit or rate limit (add billing at platform.openai.com).")
}

# ------------------------------------------------------------------ eval
Step "6/6  Curated eval set (21 questions, costs a few US cents at most)"
$answer = Read-Host "   Run it now? [Y/n]"
if ($answer -notmatch "^[nN]") {
    $null = Run "npm run eval" { npm run eval }
    Log "   Details: evals\results\openai-latest.json"
}

Log ""
Log "SETUP COMPLETE" "Green"
Log "Start the app with start-app.bat, then open http://localhost:3000" "Green"
Read-Host "Press Enter to close"
