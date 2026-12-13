[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$ComposeFile = "infrastructure\docker\docker-compose.yml",
  [string]$EnvFile = ".env",
  [string]$PostgresService = "postgres",
  [string]$TargetDb = "",
  [string]$DatabaseUser = "",
  [string]$DatabaseUrl = "",
  [ValidateSet("Auto", "Native", "Docker", "Logical")]
  [string]$Mode = "Auto",
  [switch]$ConfirmRestore
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $ConfirmRestore) {
  throw "Restore aborted: pass -ConfirmRestore explicitly to confirm overwriting target PostgreSQL data."
}

if (-not (Test-Path -LiteralPath $BackupFile)) {
  throw "Backup file not found: $BackupFile"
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

if (-not $TargetDb) { $TargetDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "clinica" } }
if (-not $DatabaseUser) { $DatabaseUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "clinica" } }
if (-not $DatabaseUrl -and $env:DATABASE_URL) { $DatabaseUrl = $env:DATABASE_URL }

# Mandatory SHA-256 verification before restore
$hashFile = "$BackupFile.sha256"
if (-not (Test-Path -LiteralPath $hashFile)) {
  throw "Missing SHA-256 sidecar file: $hashFile. Refusing to restore unverified backup."
}
$expectedHash = ((Get-Content -LiteralPath $hashFile -TotalCount 1).Trim() -split "\s+")[0].ToLowerInvariant()
$actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $BackupFile).Hash.ToLowerInvariant()
if ($expectedHash -ne $actualHash) {
  throw "SHA-256 mismatch for $BackupFile (expected $expectedHash, got $actualHash). Restore aborted."
}
Write-Host "[restore-postgres] SHA-256 verified ($actualHash)."

$isLogical = $BackupFile.EndsWith(".logical.json") -or ($Mode -eq "Logical")
if ($isLogical) {
  if (-not $DatabaseUrl) { throw "DATABASE_URL is required for logical restore." }
  Write-Host "[restore-postgres] Restoring logical snapshot into target database..."
  & pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in $BackupFile
  if ($LASTEXITCODE -ne 0) { throw "Logical backup verification failed." }
  & pnpm exec tsx scripts/backup/pg-logical-backup.ts restore --database-url $DatabaseUrl --in $BackupFile
  if ($LASTEXITCODE -ne 0) { throw "Logical PostgreSQL restore failed." }
  Write-Host "[restore-postgres] Logical restore completed and row counts verified."
  exit 0
}

$hasPgRestore = [bool](Get-Command pg_restore -ErrorAction SilentlyContinue)
$hasDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)

$resolvedMode = $Mode
if ($resolvedMode -eq "Auto") {
  if ($hasPgRestore -and $DatabaseUrl) {
    $resolvedMode = "Native"
  } elseif ($hasDocker -and (Test-Path -LiteralPath $ComposeFile)) {
    $resolvedMode = "Docker"
  } else {
    throw "No restore driver available: install pg_restore or Docker Compose."
  }
}

if ($resolvedMode -eq "Native") {
  if (-not $hasPgRestore) { throw "pg_restore is not installed on PATH." }
  if (-not $DatabaseUrl) { throw "DATABASE_URL is required for -Mode Native." }

  & pg_restore --list "$BackupFile" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Backup archive failed pg_restore --list check." }

  Write-Host "[restore-postgres] Restoring dump with native pg_restore into $DatabaseUrl ..."
  & pg_restore --clean --if-exists --no-owner --no-privileges --disable-triggers --single-transaction --dbname="$DatabaseUrl" "$BackupFile"
  if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE." }
} elseif ($resolvedMode -eq "Docker") {
  if (-not $hasDocker) { throw "docker CLI is not installed on PATH." }
  $containerTmp = "/tmp/clinica_restore_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
  try {
    Write-Host "[restore-postgres] Copying verified dump into container ($PostgresService) -> $containerTmp ..."
    & docker compose -f $ComposeFile cp "$BackupFile" "${PostgresService}:${containerTmp}"
    if ($LASTEXITCODE -ne 0) { throw "docker compose cp failed (exit $LASTEXITCODE)." }

    & docker compose -f $ComposeFile exec -T $PostgresService pg_restore --list $containerTmp | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Container pg_restore --list failed." }

    Write-Host "[restore-postgres] Restoring into database '$TargetDb' ..."
    & docker compose -f $ComposeFile exec -T $PostgresService pg_restore -U $DatabaseUser -d $TargetDb --clean --if-exists --no-owner --no-privileges --disable-triggers --single-transaction $containerTmp
    if ($LASTEXITCODE -ne 0) { throw "Container pg_restore failed (exit $LASTEXITCODE)." }
  } finally {
    & docker compose -f $ComposeFile exec -T $PostgresService rm -f $containerTmp 2>$null | Out-Null
  }
}

Write-Host "[restore-postgres] PostgreSQL restore completed successfully."
