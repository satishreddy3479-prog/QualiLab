<#
.SYNOPSIS
    Digitally signs SixSigmaDesktop.exe using Windows Authenticode (company PKI or commercial certificate).
.DESCRIPTION
    Signing with a certificate trusted by your organization removes the "Unknown publisher" SmartScreen
    block on managed corporate PCs.
.EXAMPLE
    .\scripts\sign_release.ps1 -CertThumbprint "YOUR_CERT_THUMBPRINT"
.EXAMPLE
    .\scripts\sign_release.ps1 -PfxPath "C:\certs\company-codesign.pfx" -PfxPassword "secret"
#>
param(
    [string]$TargetPath = "dist\SixSigmaDesktop.exe",
    [string]$CertThumbprint = "",
    [string]$PfxPath = "",
    [string]$PfxPassword = "",
    [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $TargetPath)) {
    throw "Target binary not found: $TargetPath"
}

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
    $kits = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($kits) { $signtool = $kits.FullName }
} else {
    $signtool = $signtool.Source
}

if (-not [string]::IsNullOrWhiteSpace($PfxPath)) {
    if (-not (Test-Path $PfxPath)) {
        throw "PFX certificate file not found: $PfxPath"
    }
    if ($signtool) {
        $argsList = @("sign", "/fd", "SHA256", "/tr", $TimestampUrl, "/td", "SHA256", "/f", $PfxPath)
        if (-not [string]::IsNullOrWhiteSpace($PfxPassword)) {
            $argsList += @("/p", $PfxPassword)
        }
        $argsList += $TargetPath
        & $signtool @argsList
        if ($LASTEXITCODE -ne 0) { throw "signtool failed with exit code $LASTEXITCODE" }
    } else {
        $sec = if ($PfxPassword) { ConvertTo-SecureString $PfxPassword -AsPlainText -Force } else { $null }
        $cert = if ($sec) {
            New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($PfxPath, $sec)
        } else {
            New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($PfxPath)
        }
        $res = Set-AuthenticodeSignature -FilePath $TargetPath -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $TimestampUrl
        if ($res.Status -ne "Valid") {
            throw "Authenticode signing status: $($res.Status) ($($res.StatusMessage))"
        }
    }
} elseif (-not [string]::IsNullOrWhiteSpace($CertThumbprint)) {
    $cert = Get-ChildItem "Cert:\CurrentUser\My\$CertThumbprint", "Cert:\LocalMachine\My\$CertThumbprint" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $cert) {
        throw "Certificate thumbprint '$CertThumbprint' not found in CurrentUser\My or LocalMachine\My."
    }
    if ($signtool) {
        & $signtool sign /fd SHA256 /sha1 $CertThumbprint /tr $TimestampUrl /td SHA256 $TargetPath
        if ($LASTEXITCODE -ne 0) { throw "signtool failed with exit code $LASTEXITCODE" }
    } else {
        $res = Set-AuthenticodeSignature -FilePath $TargetPath -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $TimestampUrl
        if ($res.Status -ne "Valid") {
            throw "Authenticode signing status: $($res.Status) ($($res.StatusMessage))"
        }
    }
} else {
    throw "Specify either -CertThumbprint or -PfxPath to sign $TargetPath."
}

$verify = Get-AuthenticodeSignature -FilePath $TargetPath
Write-Host "Signature check: $($verify.Status) — Subject: $($verify.SignerCertificate.Subject)" -ForegroundColor Green
