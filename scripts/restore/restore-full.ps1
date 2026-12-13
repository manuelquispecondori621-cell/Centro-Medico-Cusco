[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BundleDir,
  [string]$ComposeFile = "infrastructure\docker\docker-compose.yml",
  [string]$EnvFile = ".env",
  [string]$TargetDb = "",
  [string]$DatabaseUrl = "",
  [ValidateSet("Auto", "Native", "Docker", "Logical")]
  [string]$PostgresMode = "Auto",
  [switch]$ConfirmRestore
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $ConfirmRestore) {
  throw "Full restore aborted: pass -ConfirmRestore explicitly to confirm restoring PostgreSQL and MinIO."
}

$backupScriptRoot = Resolve-Path (Join-Path $PSScriptRoot "..\backup")
& "$backupScriptRoot\verify-backup.ps1" -BundleDir $BundleDir
if ($LASTEXITCODE -ne 0) { throw "Bundle verification failed before restore. Aborting." }

$manifest = Get-Content -LiteralPath (Join-Path $BundleDir "bundle-manifest.json") -Raw | ConvertFrom-Json
$pgPath = Join-Path $BundleDir ($manifest.postgres.file -replace "/", "\")
$minioDir = Join-Path $BundleDir ($manifest.minio.dir -replace "/", "\")

Write-Host "=== [restore-full] Step 1/2: Restoring PostgreSQL from $pgPath ==="
& "$PSScriptRoot\restore-postgres.ps1" `
  -BackupFile $pgPath `
  -ComposeFile $ComposeFile `
  -EnvFile $EnvFile `
  -TargetDb $TargetDb `
  -DatabaseUrl $DatabaseUrl `
  -Mode $PostgresMode `
  -ConfirmRestore
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL restore failed." }

Write-Host "=== [restore-full] Step 2/2: Restoring MinIO from $minioDir ==="
& "$PSScriptRoot\restore-minio.ps1" `
  -BackupDir $minioDir `
  -EnvFile $EnvFile `
  -ConfirmRestore
if ($LASTEXITCODE -ne 0) { throw "MinIO restore failed." }

Write-Host "=== [restore-full] Full system restore completed and verified ==="
