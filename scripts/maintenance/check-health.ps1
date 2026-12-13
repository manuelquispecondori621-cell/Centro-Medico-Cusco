$ErrorActionPreference = "Continue"

Write-Host "=== Estado de contenedores Docker ==="
if (Get-Command docker -ErrorAction SilentlyContinue) {
  docker compose ps
} else {
  Write-Warning "Docker CLI no está instalado en este equipo."
}

$apiPort = if ($env:API_PORT) { $env:API_PORT } else { "4000" }
$webPort = if ($env:WEB_PORT) { $env:WEB_PORT } else { "3000" }

Write-Host "`n=== Sonda API Liveness ==="
try {
  Invoke-RestMethod -Uri "http://127.0.0.1:${apiPort}/api/v1/health/live" -TimeoutSec 3 | ConvertTo-Json -Depth 4
} catch {
  Write-Warning "API /health/live no responde en puerto $apiPort"
}

Write-Host "`n=== Sonda API Readiness ==="
try {
  Invoke-RestMethod -Uri "http://127.0.0.1:${apiPort}/api/v1/health/ready" -TimeoutSec 5 | ConvertTo-Json -Depth 5
} catch {
  Write-Warning "API /health/ready reportó estado no listo o sin respuesta"
}

Write-Host "`n=== Sonda Web Frontend ==="
try {
  Invoke-RestMethod -Uri "http://127.0.0.1:${webPort}/api/health" -TimeoutSec 3 | ConvertTo-Json -Depth 4
} catch {
  Write-Warning "Frontend /api/health no responde en puerto $webPort"
}
