$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "[1/3] Building React frontend..."
Push-Location frontend
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "[2/3] Running pytest verification suite..."
.\.venv\Scripts\python.exe -m pytest -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[3/3] Packaging portable Windows executable via PyInstaller..."
.\.venv\Scripts\pyinstaller.exe `
  --noconfirm `
  --clean `
  --windowed `
  --onedir `
  --name "QualiLabDesktop" `
  --icon "assets\qualilab.ico" `
  --add-data "frontend\dist;frontend\dist" `
  --add-data "assets;assets" `
  desktop_app.py
if ($LASTEXITCODE -ne 0) {
  Write-Error "PyInstaller failed (exit code $LASTEXITCODE). If QualiLabDesktop.exe is open, close it first."
  exit $LASTEXITCODE
}

Write-Host "Build complete: dist\QualiLabDesktop\QualiLabDesktop.exe"
