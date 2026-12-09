# Loads .env into the process, imports the generated workflow (if needed),
# then executes it by ID with the n8n CLI (no n8n UI required).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/n8n-run.ps1
#        powershell -ExecutionPolicy Bypass -File scripts/n8n-run.ps1 -WorkflowFile other.json
#        powershell -ExecutionPolicy Bypass -File scripts/n8n-run.ps1 -Reimport
#
# Re-running without -Reimport executes the workflow already stored in n8n.
# -Reimport imports the current JSON again (creates a new copy if the name exists).

param(
    [string]$WorkflowFile = 'workflow/mysivi-ad-intel.n8n.json',
    [switch]$Reimport
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'

if (-not (Test-Path $envFile)) {
    Write-Host 'Missing .env. Copy .env.example and add keys.' -ForegroundColor Red
    exit 1
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
        Set-Item -Path ('Env:' + $matches[1]) -Value $matches[2].Trim()
    }
}

foreach ($name in @('APIFY_TOKEN', 'GEMINI_API_KEY')) {
    $value = [Environment]::GetEnvironmentVariable($name, 'Process')
    if (-not $value -or $value -like '*xxxx*') {
        Write-Host "$name is missing or still the placeholder. Edit .env first." -ForegroundColor Red
        exit 1
    }
}

# Absolute path so the report always lands in this repo, wherever n8n runs from.
if (-not $env:MYSIVI_REPORT_PATH) {
    $env:MYSIVI_REPORT_PATH = Join-Path $root 'output\ad_report.html'
}

$workflowPath = if ([System.IO.Path]::IsPathRooted($WorkflowFile)) { $WorkflowFile } else { Join-Path $root $WorkflowFile }
if (-not (Test-Path $workflowPath)) {
    Write-Host "Workflow not found: $workflowPath" -ForegroundColor Red
    exit 1
}

$workflowName = (Get-Content -Raw $workflowPath | ConvertFrom-Json).name
Write-Host "Workflow: $workflowName" -ForegroundColor Green

function Find-WorkflowId {
    $list = npx --yes n8n list:workflow 2>&1 | Out-String
    $match = $list -split "`r?`n" | Where-Object { $_ -match '^([A-Za-z0-9]+)\|(.+)$' -and $matches[2].Trim() -eq $workflowName } | Select-Object -Last 1
    if ($match -and $match -match '^([A-Za-z0-9]+)\|') { return $matches[1] }
    return $null
}

Push-Location $root
try {
    $existingId = Find-WorkflowId

    if ($Reimport -or -not $existingId) {
        Write-Host 'Importing workflow...' -ForegroundColor Green
        # Reuse the existing ID so a re-import updates in place instead of creating a copy.
        $tempFile = Join-Path ([System.IO.Path]::GetTempPath()) ('mysivi-' + [guid]::NewGuid().ToString('N') + '.json')
        try {
            $wf = Get-Content -Raw $workflowPath | ConvertFrom-Json
            if ($existingId) {
                $wf | Add-Member -NotePropertyName id -NotePropertyValue $existingId -Force
            }
            $json = $wf | ConvertTo-Json -Depth 100
            [System.IO.File]::WriteAllText($tempFile, $json, (New-Object System.Text.UTF8Encoding($false)))
            npx --yes n8n import:workflow --input=$tempFile
            if ($LASTEXITCODE -ne 0) { throw 'Workflow import failed.' }
        }
        finally {
            if (Test-Path $tempFile) { Remove-Item $tempFile -Force }
        }
    }

    $workflowId = Find-WorkflowId
    if (-not $workflowId) { throw "Could not find workflow '$workflowName' after import." }

    Write-Host "Executing workflow $workflowId ..." -ForegroundColor Green
    npx --yes n8n execute --id $workflowId
}
finally {
    Pop-Location
}
