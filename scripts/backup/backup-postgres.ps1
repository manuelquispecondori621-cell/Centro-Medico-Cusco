[CmdletBinding()]
param(
  [string]$OutputDir = "backups\postgres",
  [string]$ComposeFile = "infrastructure\docker\docker-compose.yml",
  [string]$EnvFile = ".env",
  [string]$PostgresService = "postgres",
  [string]$DatabaseName = "",
  [string]$DatabaseUser = "",
  [string]$DatabaseUrl = "",
  [ValidateSet("Auto", "Native", "Docker", "Logical")]
  [string]$Mode = "Auto"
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

if (-not $DatabaseName) { $DatabaseName = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "clinica" } }
if (-not $DatabaseUser) { $DatabaseUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "clinica" } }
if (-not $DatabaseUrl -and $env:DATABASE_URL) { $DatabaseUrl = $env:DATABASE_URL }

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"

$hasPgDump = [bool](Get-Command pg_dump -ErrorAction SilentlyContinue)
$hasPgRestore = [bool](Get-Command pg_restore -ErrorAction SilentlyContinue)
$hasDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)

$resolvedMode = $Mode
if ($resolvedMode -eq "Auto") {
  if ($hasPgDump -and $DatabaseUrl) {
    $resolvedMode = "Native"
  } elseif ($hasDocker -and (Test-Path -LiteralPath $ComposeFile)) {
    $resolvedMode = "Docker"
  } elseif ($DatabaseUrl) {
    $resolvedMode = "Logical"
  } else {
    throw "No backup driver available: install pg_dump, Docker Compose, or provide DATABASE_URL for -Mode Logical."
  }
}

if ($resolvedMode -eq "Logical") {
  $outputFile = Join-Path $OutputDir "clinica_pg_$timestamp.logical.json"
  Write-Host "[backup-postgres] Running logical MVCC snapshot to $outputFile ..."
  & pnpm exec tsx scripts/backup/pg-logical-backup.ts backup --database-url $DatabaseUrl --out $outputFile
  if ($LASTEXITCODE -ne 0) { throw "Logical PostgreSQL backup failed (exit $LASTEXITCODE)." }
  & pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in $outputFile
  if ($LASTEXITCODE -ne 0) { throw "Logical PostgreSQL backup verification failed (exit $LASTEXITCODE)." }
  Write-Host "[backup-postgres] Logical backup verified: $outputFile"
  exit 0
}

$dumpFile = Join-Path $OutputDir "clinica_pg_$timestamp.dump"
$hashFile = "$dumpFile.sha256"

if ($resolvedMode -eq "Native") {
  if (-not $hasPgDump) { throw "pg_dump is not installed on PATH." }
  if (-not $DatabaseUrl) { throw "DATABASE_URL is required for -Mode Native." }

  Write-Host "[backup-postgres] Running native binary-safe pg_dump -Fc -f $dumpFile ..."
  & pg_dump --format=custom --no-owner --no-privileges --file="$dumpFile" "$DatabaseUrl"
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE." }

  if ($hasPgRestore) {
    Write-Host "[backup-postgres] Verifying custom dump archive with pg_restore --list ..."
    & pg_restore --list "$dumpFile" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pg_restore --list verification failed for $dumpFile." }
  }
} elseif ($resolvedMode -eq "Docker") {
  if (-not $hasDocker) { throw "docker CLI is not installed on PATH." }
  $containerTmp = "/tmp/clinica_pg_$timestamp.dump"
  Write-Host "[backup-postgres] Running pg_dump inside container ($PostgresService) -> $containerTmp ..."
  try {
    & docker compose -f $ComposeFile exec -T $PostgresService pg_dump -U $DatabaseUser -d $DatabaseName --format=custom --no-owner --no-privileges -f $containerTmp
    if ($LASTEXITCODE -ne 0) { throw "Container pg_dump failed (exit $LASTEXITCODE)." }

    & docker compose -f $ComposeFile exec -T $PostgresService pg_restore --list $containerTmp | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Container pg_restore --list verification failed." }

    Write-Host "[backup-postgres] Copying binary dump safely via docker compose cp -> $dumpFile ..."
    & docker compose -f $ComposeFile cp "${PostgresService}:${containerTmp}" "$dumpFile"
    if ($LASTEXITCODE -ne 0) { throw "docker compose cp failed (exit $LASTEXITCODE)." }
  } finally {
    & docker compose -f $ComposeFile exec -T $PostgresService rm -f $containerTmp 2>$null | Out-Null
  }
}

if (-not (Test-Path -LiteralPath $dumpFile) -or (Get-Item -LiteralPath $dumpFile).Length -eq 0) {
  throw "Backup dump file was not created or is empty: $dumpFile"
}

$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $dumpFile).Hash.ToLowerInvariant()
$fileName = [System.IO.Path]::GetFileName($dumpFile)
"$hash  $fileName" | Set-Content -LiteralPath $hashFile -Encoding ASCII

Write-Host "[backup-postgres] Backup completed and verified:"
Write-Host "  Dump   : $dumpFile"
Write-Host "  SHA256 : $hashFile ($hash)"
