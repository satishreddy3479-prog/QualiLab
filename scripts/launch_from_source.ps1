<#
.SYNOPSIS
    Launches Six Sigma from Python source on corporate PCs where unsigned downloaded .exe binaries are blocked.
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root

$py = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) {
    $sysPy = Get-Command python -ErrorAction SilentlyContinue
    if (-not $sysPy) {
        throw "Python environment not found. Create .venv or install Python 3.11+."
    }
    $py = $sysPy.Source
}

Write-Host "Starting Six Sigma Desktop from local Python environment..." -ForegroundColor Cyan
& $py desktop_app.py
Pop-Location
