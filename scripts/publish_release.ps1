param(
    [switch]$Rebuild
)

$ErrorActionPreference = "Stop"

if ($Rebuild) {
    .\build_portable.ps1 -PublishRelease
} else {
    .\.venv\Scripts\python.exe scripts\publish_release.py
}
