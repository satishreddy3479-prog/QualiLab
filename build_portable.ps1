param(
    [switch]$SkipTests,
    [switch]$OneDir,
    [switch]$PublishRelease,
    [string]$CertThumbprint = "",
    [string]$PfxPath = "",
    [string]$PfxPassword = "",
    [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

Write-Host "=== Building Six Sigma Desktop Portable App ===" -ForegroundColor Cyan

# 1. Build React + Vite production frontend
Push-Location "frontend"
if (-not (Test-Path "node_modules")) {
    Write-Host "[1/5] Installing frontend packages..." -ForegroundColor Yellow
    npm install
}
Write-Host "[1/5] Building frontend assets..." -ForegroundColor Yellow
npm run build
Pop-Location

# 2. Verify Python environment
$py = ".\.venv\Scripts\python.exe"
$pytest = ".\.venv\Scripts\pytest.exe"
$pyinstaller = ".\.venv\Scripts\pyinstaller.exe"

if (-not (Test-Path $py)) {
    throw "Virtual environment not found at .\.venv\. Create it and install pyproject.toml dependencies first."
}

# 3. Regenerate validation certificate & manifest (NIST StRD + reference cases + tests)
Write-Host "[2/5] Generating statistical validation manifest..." -ForegroundColor Yellow
& $py -u generate_validation_manifest.py

# 4. Run full test suites (unless -SkipTests is explicitly passed)
if (-not $SkipTests) {
    Write-Host "[3/5] Running full pytest suite..." -ForegroundColor Yellow
    & $pytest tests/ test_edge_cases.py test_reference_cases.py -v
} else {
    Write-Host "[3/5] Skipping pytest suite (-SkipTests specified)" -ForegroundColor DarkYellow
}

# 5. Package with PyInstaller via maintained SixSigmaDesktop.spec
Write-Host "[4/5] Cleaning prior build artifacts..." -ForegroundColor Yellow
if (Test-Path "build") { Remove-Item -Recurse -Force "build" }

if ($OneDir) {
    Write-Host "[5/5] Packaging portable onedir bundle..." -ForegroundColor Yellow
    if (Test-Path "dist\SixSigmaDesktop") { Remove-Item -Recurse -Force "dist\SixSigmaDesktop" }
    & $pyinstaller --noconfirm --clean --onedir --name "SixSigmaDesktop" SixSigmaDesktop.spec
    Write-Host "Done! Portable bundle ready at: dist\SixSigmaDesktop\SixSigmaDesktop.exe" -ForegroundColor Green
} else {
    Write-Host "[5/5] Packaging standalone EXE with SixSigmaDesktop.spec..." -ForegroundColor Yellow
    & $pyinstaller --noconfirm --clean SixSigmaDesktop.spec
    Write-Host "Done! Standalone binary ready at: dist\SixSigmaDesktop.exe" -ForegroundColor Green

    if (-not [string]::IsNullOrWhiteSpace($CertThumbprint) -or -not [string]::IsNullOrWhiteSpace($PfxPath)) {
        Write-Host "[5.5/6] Signing SixSigmaDesktop.exe with Authenticode certificate..." -ForegroundColor Yellow
        & .\scripts\sign_release.ps1 -TargetPath "dist\SixSigmaDesktop.exe" -CertThumbprint $CertThumbprint -PfxPath $PfxPath -PfxPassword $PfxPassword -TimestampUrl $TimestampUrl
    }

    if ($PublishRelease) {
        Write-Host "[6/6] Updating single GitHub Release (latest)..." -ForegroundColor Yellow
        & $py scripts\publish_release.py
    }
}
