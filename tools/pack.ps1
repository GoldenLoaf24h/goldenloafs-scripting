[CmdletBinding()]
param(
    [string]$Name,
    [string]$Owner = 'GoldenLoaf24h',
    [string]$Repo = 'goldenloafs-scripting',
    [string]$Branch = 'main'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$scriptsRoot = Join-Path $repoRoot 'scripts'
$distRoot = Join-Path $repoRoot 'dist'

if (-not (Test-Path -LiteralPath $scriptsRoot)) {
    throw "Scripts directory not found: $scriptsRoot"
}
New-Item -ItemType Directory -Force -Path $distRoot | Out-Null

$targets = @(if ($Name) {
    $dir = Join-Path $scriptsRoot $Name
    if (-not (Test-Path -LiteralPath $dir)) {
        throw "Script directory not found: $dir"
    }
    Get-Item -LiteralPath $dir
} else {
    Get-ChildItem -LiteralPath $scriptsRoot -Directory | Sort-Object Name
})

if ($targets.Count -eq 0) {
    throw "No script directories found under $scriptsRoot"
}

$excludedNames = @('.DS_Store', 'Thumbs.db', 'desktop.ini')
$excludedDirs = @('.git', 'node_modules', '__MACOSX')

foreach ($dir in $targets) {
    $slug = $dir.Name
    $manifestPath = Join-Path $dir.FullName 'script.json'
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        Write-Warning "Skipping '$slug': missing script.json"
        continue
    }

    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $entry = if ($manifest.entry) { [string]$manifest.entry } else { 'index.tsx' }
    $entryPath = Join-Path $dir.FullName $entry
    if (-not (Test-Path -LiteralPath $entryPath)) {
        throw "Script '$slug' is missing configured entry file: $entry"
    }

    $outPath = Join-Path $distRoot "$slug.scripting"

    $basePrefix = $dir.FullName.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
    $files = @(Get-ChildItem -LiteralPath $dir.FullName -Recurse -File | Where-Object {
        if ($excludedNames -contains $_.Name) { return $false }
        $rel = $_.FullName.Substring($basePrefix.Length)
        $parts = $rel -split '[\\/]'
        foreach ($part in $parts) {
            if ($excludedDirs -contains $part) { return $false }
        }
        return $true
    } | Sort-Object { $_.FullName.Substring($basePrefix.Length).Replace('\', '/') })

    $fs = [System.IO.File]::Open($outPath, [System.IO.FileMode]::Create)
    try {
        $zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false)
        try {
            foreach ($file in $files) {
                $entryName = $file.FullName.Substring($basePrefix.Length).Replace('\', '/')
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                    $zip,
                    $file.FullName,
                    $entryName,
                    [System.IO.Compression.CompressionLevel]::Optimal
                ) | Out-Null
            }
        } finally {
            $zip.Dispose()
        }
    } finally {
        $fs.Dispose()
    }

    $size = (Get-Item -LiteralPath $outPath).Length
    $rawUrl = "https://raw.githubusercontent.com/$Owner/$Repo/$Branch/dist/$slug.scripting"
    $treeUrl = "https://github.com/$Owner/$Repo/tree/$Branch/scripts/$slug"

    Write-Host "Packed: dist/$slug.scripting ($($files.Count) files, $size bytes)"
    Write-Host "  Raw:    $rawUrl"
    Write-Host "  Source: $treeUrl"
}
