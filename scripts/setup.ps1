# Loads .env into the current PowerShell session and starts n8n from the repo root.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/setup.ps1

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'

if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $root '.env.example') $envFile
    Write-Host 'Created .env from .env.example.' -ForegroundColor Yellow
    Write-Host 'Fill in APIFY_TOKEN and GEMINI_API_KEY, then rerun this script.' -ForegroundColor Yellow
    exit 1
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
        Set-Item -Path ("Env:" + $matches[1]) -Value $matches[2].Trim()
    }
}

if (-not $env:APIFY_TOKEN -or $env:APIFY_TOKEN -like '*xxxx*') {
    Write-Host 'APIFY_TOKEN is missing or still the placeholder. Edit .env first.' -ForegroundColor Red
    exit 1
}

if (-not $env:GEMINI_API_KEY -or $env:GEMINI_API_KEY -like '*xxxx*') {
    Write-Host 'GEMINI_API_KEY is missing or still the placeholder. Edit .env first.' -ForegroundColor Red
    exit 1
}

Write-Host 'Tokens loaded. Starting n8n at http://localhost:5678 (Ctrl+C to stop).' -ForegroundColor Green
Push-Location $root
try {
    npx n8n
}
finally {
    Pop-Location
}
