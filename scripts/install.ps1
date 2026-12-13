# VelaTerm Server installer for Windows (PowerShell 5.1+ / PowerShell 7+).
#
#   irm https://dl.velaterm.com/server/install.ps1 | iex
#   $env:VELA_MIRROR = "cn"; irm https://dl.velaterm.cn/server/install.ps1 | iex
#
# Downloads the signed windows-x86_64 vela-server archive, verifies SHA-256 (and minisign signature when
# minisign.exe is installed), unpacks vela-server.exe into %USERPROFILE%\.velaterm\bin, and adds the
# directory to the current user's PATH without requiring Administrator privileges.

[CmdletBinding()]
param(
    [string]$Version = $env:VELA_VERSION,
    [string]$InstallDir = $env:VELA_INSTALL_DIR,
    [string]$Mirror = $env:VELA_MIRROR,
    [string]$DlBase = $env:VELA_DL_BASE,
    [switch]$NoModifyPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Embedded minisign public key shared with VelaTerm's updater.
$PubKeyB64 = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDg3QkY3RjE5NjU5NEIzN0YKUldSL3M1UmxHWCsvaDF4bkdReURmL2FLV2ZRbDU1V0xyRGV0dHZwQnBibWxPU3pGdXRjc2x4eCsK"

function Fail([string]$Message) {
    throw "vela-server install: $Message"
}

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
    # PowerShell 7 on modern .NET already negotiates TLS 1.2/1.3 by default.
}

if ([string]::IsNullOrWhiteSpace($DlBase)) {
    if (-not [string]::IsNullOrWhiteSpace($Mirror)) {
        switch ($Mirror.Trim().ToLowerInvariant()) {
            "cn"     { $DlBase = "https://dl.velaterm.cn" }
            "global" { $DlBase = "https://dl.velaterm.com" }
            default  { Fail "invalid mirror '$Mirror' (expected 'global' or 'cn')" }
        }
    } else {
        $DlBase = "https://dl.velaterm.com"
    }
}
$DlBase = $DlBase.TrimEnd("/")
$IsCnMirror = $DlBase.StartsWith("https://dl.velaterm.cn", [System.StringComparison]::OrdinalIgnoreCase)

$UserHome = if (-not [string]::IsNullOrWhiteSpace($env:USERPROFILE)) {
    $env:USERPROFILE
} else {
    [Environment]::GetFolderPath("UserProfile")
}
if ([string]::IsNullOrWhiteSpace($UserHome)) {
    Fail "cannot determine the user profile directory"
}

$RootDir = Join-Path $UserHome ".velaterm"
if ([string]::IsNullOrWhiteSpace($InstallDir)) {
    $InstallDir = Join-Path $RootDir "bin"
}

$Arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
if ($Arch -ne "x64" -and $Arch -ne "arm64") {
    if ($env:PROCESSOR_ARCHITECTURE -notin @("AMD64", "ARM64")) {
        Fail "unsupported CPU architecture '$Arch' (vela-server for Windows requires 64-bit Windows)"
    }
}
$PlatKey = "windows-x86_64"

function Validate-DownloadUrl([string]$Url) {
    $ok = $Url.StartsWith("https://dl.velaterm.com/", [System.StringComparison]::OrdinalIgnoreCase) -or
          $Url.StartsWith("https://dl.velaterm.cn/", [System.StringComparison]::OrdinalIgnoreCase) -or
          $Url.StartsWith("$DlBase/", [System.StringComparison]::OrdinalIgnoreCase)
    if (-not $ok) {
        Fail "unexpected download URL: $Url"
    }
}

function Localize-DownloadUrl([string]$Url) {
    $prefix = "https://dl.velaterm.com/"
    if ($Url.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase) -and
        -not $DlBase.Equals("https://dl.velaterm.com", [System.StringComparison]::OrdinalIgnoreCase)) {
        return "$DlBase/" + $Url.Substring($prefix.Length)
    }
    return $Url
}

function Fetch-File([string]$Url, [string]$OutFile) {
    if ($Url.StartsWith("file://", [System.StringComparison]::OrdinalIgnoreCase)) {
        $localPath = ([Uri]$Url).LocalPath
        Copy-Item -LiteralPath $localPath -Destination $OutFile -Force
        return
    }
    Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing
}

New-Item -ItemType Directory -Force -Path $RootDir | Out-Null
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$WorkDir = Join-Path $RootDir (".install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null

try {
    if ([string]::IsNullOrWhiteSpace($Version)) {
        $LatestFile = Join-Path $WorkDir "latest.json"
        try {
            Fetch-File "$DlBase/server/latest.json" $LatestFile
        } catch {
            Fetch-File "$DlBase/latest.json" $LatestFile
        }
        $LatestObj = Get-Content -LiteralPath $LatestFile -Raw -Encoding UTF8 | ConvertFrom-Json
        $Version = [string]$LatestObj.version
    }
    $Version = $Version.Trim().TrimStart("v", "V")
    if ([string]::IsNullOrWhiteSpace($Version) -or $Version -notmatch '^[0-9A-Za-z.+\-]+$') {
        Fail "invalid release version '$Version'"
    }

    Write-Host "Installing vela-server $Version for $PlatKey..."
    $ManifestFile = Join-Path $WorkDir "server-manifest.json"
    Fetch-File "$DlBase/server/$Version/server-manifest.json" $ManifestFile
    $Manifest = Get-Content -LiteralPath $ManifestFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $Entry = $Manifest.platforms.$PlatKey
    if ($null -eq $Entry) {
        Fail "release $Version has no build for $PlatKey"
    }

    $VerifiedBy = ""
    $StagedExe = $null

    $HasZip = (-not [string]::IsNullOrWhiteSpace($Entry.zip_url)) -and
              (-not [string]::IsNullOrWhiteSpace($Entry.zip_sha256))
    if ($HasZip) {
        Validate-DownloadUrl ([string]$Entry.zip_url)
        $ZipUrl = Localize-DownloadUrl ([string]$Entry.zip_url)
        $ZipPath = Join-Path $WorkDir "vela-server.zip"
        Fetch-File $ZipUrl $ZipPath

        $GotZipHash = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
        $WantZipHash = ([string]$Entry.zip_sha256).Trim().ToLowerInvariant()
        if ($GotZipHash -ne $WantZipHash) {
            Fail "archive SHA-256 mismatch; nothing was installed"
        }

        $MinisignCmd = Get-Command "minisign.exe" -ErrorAction SilentlyContinue
        if ($null -eq $MinisignCmd) {
            $MinisignCmd = Get-Command "minisign" -ErrorAction SilentlyContinue
        }
        if ($null -ne $MinisignCmd -and -not [string]::IsNullOrWhiteSpace($Entry.zip_signature)) {
            $PubPath = Join-Path $WorkDir "key.pub"
            $SigPath = Join-Path $WorkDir "vela-server.zip.minisig"
            [IO.File]::WriteAllBytes($PubPath, [Convert]::FromBase64String($PubKeyB64))
            [IO.File]::WriteAllBytes($SigPath, [Convert]::FromBase64String(([string]$Entry.zip_signature).Trim()))
            & $MinisignCmd.Source -Vq -m $ZipPath -p $PubPath -x $SigPath
            if ($LASTEXITCODE -ne 0) {
                Fail "minisign signature verification failed; nothing was installed"
            }
            $VerifiedBy = "minisign"
        }

        $UnpackDir = Join-Path $WorkDir "unpacked"
        Expand-Archive -LiteralPath $ZipPath -DestinationPath $UnpackDir -Force
        $Candidate = Join-Path $UnpackDir "vela-server.exe"
        if (-not (Test-Path -LiteralPath $Candidate -PathType Leaf)) {
            Fail "archive did not contain vela-server.exe at its root"
        }
        if (-not [string]::IsNullOrWhiteSpace($Entry.sha256)) {
            $GotBinHash = (Get-FileHash -LiteralPath $Candidate -Algorithm SHA256).Hash.ToLowerInvariant()
            $WantBinHash = ([string]$Entry.sha256).Trim().ToLowerInvariant()
            if ($GotBinHash -ne $WantBinHash) {
                Fail "unpacked binary SHA-256 mismatch; nothing was installed"
            }
        }
        $StagedExe = $Candidate
    } else {
        Validate-DownloadUrl ([string]$Entry.url)
        $BinUrl = Localize-DownloadUrl ([string]$Entry.url)
        $BinPath = Join-Path $WorkDir "vela-server.exe"
        Fetch-File $BinUrl $BinPath
        $GotHash = (Get-FileHash -LiteralPath $BinPath -Algorithm SHA256).Hash.ToLowerInvariant()
        $WantHash = ([string]$Entry.sha256).Trim().ToLowerInvariant()
        if ($GotHash -ne $WantHash) {
            Fail "binary SHA-256 mismatch; nothing was installed"
        }
        $StagedExe = $BinPath
    }

    $DestExe = Join-Path $InstallDir "vela-server.exe"
    $OldExe = Join-Path $InstallDir ".vela-server.old.exe"
    if (Test-Path -LiteralPath $OldExe) {
        Remove-Item -LiteralPath $OldExe -Force -ErrorAction SilentlyContinue
    }
    try {
        Move-Item -LiteralPath $StagedExe -Destination $DestExe -Force
    } catch {
        # A running vela-server.exe locks overwriting in place on Windows, while renaming it aside is permitted.
        if (Test-Path -LiteralPath $DestExe) {
            Move-Item -LiteralPath $DestExe -Destination $OldExe -Force
            Move-Item -LiteralPath $StagedExe -Destination $DestExe -Force
        } else {
            throw
        }
    }

    $PathNote = ""
    if (-not $NoModifyPath) {
        $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
        if ($null -eq $UserPath) { $UserPath = "" }
        $Entries = $UserPath -split ";" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
        $AlreadyInUserPath = $false
        foreach ($Item in $Entries) {
            if ($Item.TrimEnd("\").Equals($InstallDir.TrimEnd("\"), [System.StringComparison]::OrdinalIgnoreCase)) {
                $AlreadyInUserPath = $true
                break
            }
        }
        if (-not $AlreadyInUserPath) {
            $NewUserPath = if ([string]::IsNullOrWhiteSpace($UserPath)) {
                $InstallDir
            } else {
                "$InstallDir;$UserPath"
            }
            [Environment]::SetEnvironmentVariable("Path", $NewUserPath, "User")
            $PathNote = "Added $InstallDir to your user PATH."
        }
        $SessionEntries = ($env:PATH -split ";") | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
        $InSession = $false
        foreach ($Item in $SessionEntries) {
            if ($Item.TrimEnd("\").Equals($InstallDir.TrimEnd("\"), [System.StringComparison]::OrdinalIgnoreCase)) {
                $InSession = $true
                break
            }
        }
        if (-not $InSession) {
            $env:PATH = "$InstallDir;$env:PATH"
        }
    }

    Write-Host ""
    if (-not [string]::IsNullOrWhiteSpace($VerifiedBy)) {
        Write-Host "Installed vela-server $Version to $DestExe (SHA-256 and $VerifiedBy signature verified)."
    } else {
        Write-Host "Installed vela-server $Version to $DestExe (SHA-256 verified)."
    }
    if (-not [string]::IsNullOrWhiteSpace($PathNote)) {
        Write-Host $PathNote
    }
    if ($IsCnMirror) {
        Write-Host "Tip: remember the China download mirror for future updates with: vela-server config set region cn"
    }
    Write-Host ""
    Write-Host "Next, link this machine to your VelaTerm account and start serving:"
    Write-Host ""
    Write-Host "  vela-server"
    Write-Host ""
    Write-Host "Or run the interactive setup wizard (Relay / LAN Web / background service):"
    Write-Host ""
    Write-Host "  vela-server init"
    Write-Host ""
} finally {
    if (Test-Path -LiteralPath $WorkDir) {
        Remove-Item -LiteralPath $WorkDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
