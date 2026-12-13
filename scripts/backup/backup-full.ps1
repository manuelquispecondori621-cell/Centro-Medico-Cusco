[CmdletBinding()]
param(
  [string]$OutputRoot = "backups\full",
  [string]$ComposeFile = "infrastructure\docker\docker-compose.yml",
  [string]$EnvFile = ".env",
  [ValidateSet("Auto", "Native", "Docker", "Logical")]
  [string]$PostgresMode = "Auto"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$bundleDir = Join-Path $OutputRoot "clinica_full_$timestamp"
$pgDir = Join-Path $bundleDir "postgres"
$minioDir = Join-Path $bundleDir "minio"

New-Item -ItemType Directory -Force -Path $pgDir, $minioDir | Out-Null

Write-Host "=== [backup-full] Starting full backup bundle: $bundleDir ==="

& "$PSScriptRoot\backup-postgres.ps1" `
  -OutputDir $pgDir `
  -ComposeFile $ComposeFile `
  -EnvFile $EnvFile `
  -Mode $PostgresMode
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL backup step failed." }

& "$PSScriptRoot\backup-minio.ps1" `
  -OutputDir $minioDir `
  -EnvFile $EnvFile
if ($LASTEXITCODE -ne 0) { throw "MinIO backup step failed." }

$pgFile = Get-ChildItem -LiteralPath $pgDir -File | Where-Object { $_.Name -like "*.dump" -or $_.Name -like "*.logical.json" } | Select-Object -First 1
$minioSubDir = Get-ChildItem -LiteralPath $minioDir -Directory | Select-Object -First 1

if (-not $pgFile) { throw "PostgreSQL artifact not found inside $pgDir." }
if (-not $minioSubDir) { throw "MinIO artifact directory not found inside $minioDir." }

$pgSha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $pgFile.FullName).Hash.ToLowerInvariant()
$minioManifestPath = Join-Path $minioSubDir.FullName "manifest.sha256.json"
$minioManifestSha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $minioManifestPath).Hash.ToLowerInvariant()

$bundleManifest = [ordered]@{
  version = 1
  createdAt = (Get-Date).ToUniversalTime().ToString("o")
  postgres = [ordered]@{
    file = "postgres/$($pgFile.Name)"
    sha256 = $pgSha256
    format = if ($pgFile.Name.EndsWith(".logical.json")) { "logical-json" } else { "pg_dump-custom" }
  }
  minio = [ordered]@{
    dir = "minio/$($minioSubDir.Name)"
    manifest = "minio/$($minioSubDir.Name)/manifest.sha256.json"
    manifestSha256 = $minioManifestSha256
  }
}

$manifestFile = Join-Path $bundleDir "bundle-manifest.json"
$bundleManifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $manifestFile -Encoding UTF8

& "$PSScriptRoot\verify-backup.ps1" -BundleDir $bundleDir
if ($LASTEXITCODE -ne 0) { throw "Full backup verification failed." }

Write-Host "=== [backup-full] Full backup bundle created and verified: $bundleDir ==="
