<#
.SYNOPSIS
    Batch-converts Minitab binary .mtw / .mpj files into open .mtp (Minitab XML) or .xlsx workbooks.
.DESCRIPTION
    Requires Minitab Desktop installed on Windows (uses the Mtb.Application COM automation interface).
    Legacy Minitab binary .mtw/.mpj files are proprietary binary OLE/compound formats; converting them to
    .mtp or .xlsx enables 100% lossless column/worksheet import in Six Sigma Desktop.
.EXAMPLE
    .\scripts\convert_minitab_to_mtp.ps1 -InputDir "C:\Data\MinitabFiles" -OutputDir "C:\Data\Converted" -Format xlsx
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$InputDir,

    [Parameter(Mandatory = $false)]
    [string]$OutputDir = "",

    [ValidateSet("mtp", "xlsx", "csv")]
    [string]$Format = "xlsx"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $InputDir)) {
    throw "Input directory not found: $InputDir"
}

if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $InputDir "converted_$Format"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

try {
    $mtb = New-Object -ComObject "Mtb.Application"
    $mtb.UserInterface.Visible = $false
    $mtb.UserInterface.DisplayAlerts = $false
} catch {
    throw "Could not start Mtb.Application COM server. Ensure Minitab Desktop is installed on this Windows machine. Details: $_"
}

$files = Get-ChildItem -Path $InputDir -File | Where-Object { $_.Extension -in ".mtw", ".mpj", ".MTW", ".MPJ" }
if ($files.Count -eq 0) {
    Write-Host "No .mtw or .mpj files found in $InputDir" -ForegroundColor Yellow
    $mtb.Quit()
    exit 0
}

$converted = 0
try {
    foreach ($f in $files) {
        $base = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
        $dest = Join-Path $OutputDir "$base.$Format"
        Write-Host "Converting $($f.Name) -> $dest ..." -ForegroundColor Cyan
        try {
            $proj = $mtb.ActiveProject
            $mtb.Open($f.FullName)
            $ws = $mtb.ActiveProject.ActiveWorksheet
            if ($Format -eq "xlsx") {
                # 1 = Minitab Excel save format
                $ws.SaveAs($dest, $true)
            } else {
                $ws.SaveAs($dest, $true)
            }
            $converted++
        } catch {
            Write-Warning "Failed converting $($f.Name): $_"
        }
    }
} finally {
    try { $mtb.Quit() } catch {}
}

Write-Host "Completed: $converted / $($files.Count) file(s) exported to $OutputDir" -ForegroundColor Green
