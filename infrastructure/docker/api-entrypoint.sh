#!/bin/sh
set -eu

echo "[clinica-api] Applying PostgreSQL migrations..."
./apps/api/node_modules/.bin/prisma migrate deploy --schema=prisma/schema.prisma

if [ "${RUN_DB_SEED_ON_BOOT:-true}" = "true" ]; then
  echo "[clinica-api] Running idempotent initial seed..."
  NODE_PATH=/app/apps/api/node_modules:/app/node_modules ./apps/api/node_modules/.bin/tsx prisma/seed.ts
fi

echo "[clinica-api] Starting NestJS API server..."
exec node apps/api/dist/main.js
