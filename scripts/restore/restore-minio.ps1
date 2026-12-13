[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDir,
  [string]$EnvFile = ".env",
  [switch]$ConfirmRestore
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $ConfirmRestore) {
  throw "Restore aborted: pass -ConfirmRestore explicitly to confirm writing objects into target MinIO buckets."
}

if (-not (Test-Path -LiteralPath $BackupDir)) {
  throw "MinIO backup directory not found: $BackupDir"
}

function Import-DotEnv([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  foreach ($line in Get-Content -LiteralPath $Path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
    $idx = $trimmed.IndexOf("=")
    if ($idx -lt 1) { continue }
    $key = $trimmed.Substring(0, $idx).Trim()
    $val = $trimmed.Substring($idx + 1).Trim().Trim('"').Trim("'")
    if (-not [Environment]::GetEnvironmentVariable($key)) {
      [Environment]::SetEnvironmentVariable($key, $val, "Process")
    }
  }
}

Import-DotEnv -Path $EnvFile

Write-Host "[restore-minio] Verifying SHA-256 manifest before restore..."
& pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$BackupDir"
if ($LASTEXITCODE -ne 0) { throw "MinIO backup manifest verification failed." }

Write-Host "[restore-minio] Restoring objects and verifying live post-restore SHA-256..."
& pnpm exec tsx scripts/backup/minio-backup-cli.ts restore --in-dir "$BackupDir"
if ($LASTEXITCODE -ne 0) { throw "MinIO restore failed (exit $LASTEXITCODE)." }

Write-Host "[restore-minio] MinIO restore completed and live integrity verified."
