[CmdletBinding()]
param(
  [string]$OutputDir = "backups\minio",
  [string]$EnvFile = ".env"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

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

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$targetDir = Join-Path $OutputDir "clinica_minio_$timestamp"
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

Write-Host "[backup-minio] Backing up all configured MinIO private buckets -> $targetDir ..."
& pnpm exec tsx scripts/backup/minio-backup-cli.ts backup --out-dir "$targetDir"
if ($LASTEXITCODE -ne 0) { throw "MinIO backup failed (exit $LASTEXITCODE)." }

Write-Host "[backup-minio] Verifying local MinIO backup SHA-256 manifest..."
& pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$targetDir"
if ($LASTEXITCODE -ne 0) { throw "MinIO backup verification failed (exit $LASTEXITCODE)." }

Write-Host "[backup-minio] Backup completed and verified: $targetDir"
