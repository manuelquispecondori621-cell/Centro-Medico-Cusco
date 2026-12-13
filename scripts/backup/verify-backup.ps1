[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BundleDir
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$manifestPath = Join-Path $BundleDir "bundle-manifest.json"
if (-not (Test-Path -LiteralPath $manifestPath)) {
  throw "bundle-manifest.json not found in $BundleDir"
}

$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json

$pgRel = $manifest.postgres.file -replace "/", "\"
$pgPath = Join-Path $BundleDir $pgRel
if (-not (Test-Path -LiteralPath $pgPath)) {
  throw "PostgreSQL backup file missing: $pgPath"
}

$actualPgHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $pgPath).Hash.ToLowerInvariant()
if ($actualPgHash -ne $manifest.postgres.sha256.ToLowerInvariant()) {
  throw "PostgreSQL backup SHA-256 mismatch in bundle (expected $($manifest.postgres.sha256), got $actualPgHash)."
}

if ($manifest.postgres.format -eq "logical-json") {
  & pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in "$pgPath"
  if ($LASTEXITCODE -ne 0) { throw "Logical PostgreSQL snapshot verification failed." }
} else {
  $hasPgRestore = [bool](Get-Command pg_restore -ErrorAction SilentlyContinue)
  if ($hasPgRestore) {
    & pg_restore --list "$pgPath" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pg_restore --list verification failed for $pgPath." }
  } else {
    Write-Host "[verify-backup] Note: pg_restore not on PATH; SHA-256 of .dump verified."
  }
}

$minioDirRel = $manifest.minio.dir -replace "/", "\"
$minioDir = Join-Path $BundleDir $minioDirRel
$minioManifestPath = Join-Path $minioDir "manifest.sha256.json"
if (-not (Test-Path -LiteralPath $minioManifestPath)) {
  throw "MinIO manifest missing: $minioManifestPath"
}

$actualMinioManifestHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $minioManifestPath).Hash.ToLowerInvariant()
if ($actualMinioManifestHash -ne $manifest.minio.manifestSha256.ToLowerInvariant()) {
  throw "MinIO manifest SHA-256 mismatch in bundle."
}

& pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$minioDir"
if ($LASTEXITCODE -ne 0) { throw "MinIO object integrity verification failed." }

Write-Host "[verify-backup] Bundle verified OK (PostgreSQL + MinIO SHA-256 intact): $BundleDir"
