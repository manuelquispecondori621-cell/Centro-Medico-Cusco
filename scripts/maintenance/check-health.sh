#!/bin/sh
set -u

API_PORT="${API_PORT:-4000}"
WEB_PORT="${WEB_PORT:-3000}"

echo "=== Estado de contenedores Docker ==="
if command -v docker >/dev/null 2>&1; then
  docker compose ps
else
  echo "[WARN] Docker CLI no está instalado en este equipo."
fi

echo ""
echo "=== API Liveness ==="
curl -sS -m 3 "http://127.0.0.1:${API_PORT}/api/v1/health/live" || echo "Sin respuesta"

echo ""
echo "=== API Readiness ==="
curl -sS -m 5 "http://127.0.0.1:${API_PORT}/api/v1/health/ready" || echo "Sin respuesta"

echo ""
echo "=== Web Frontend ==="
curl -sS -m 3 "http://127.0.0.1:${WEB_PORT}/api/health" || echo "Sin respuesta"
echo ""
