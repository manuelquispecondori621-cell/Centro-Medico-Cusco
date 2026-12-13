# Multi-stage Dockerfile para @clinica/api (NestJS Monolito Modular - LAN)
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10.34.10
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY prisma ./prisma
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/validations/package.json ./packages/validations/
COPY apps/api/package.json ./apps/api/
RUN pnpm install --frozen-lockfile --filter . --filter @clinica/api...

FROM deps AS builder
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm db:generate \
  && pnpm --filter @clinica/shared build \
  && pnpm --filter @clinica/validations build \
  && pnpm --filter @clinica/api build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV TZ=America/Lima
RUN apk add --no-cache curl tzdata openssl

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder /app/packages/validations/dist ./packages/validations/dist
COPY --from=builder /app/packages/validations/package.json ./packages/validations/package.json
COPY --from=builder /app/packages/validations/node_modules ./packages/validations/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/prisma ./prisma
COPY infrastructure/docker/api-entrypoint.sh ./infrastructure/docker/api-entrypoint.sh
RUN chmod +x ./infrastructure/docker/api-entrypoint.sh

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -f http://127.0.0.1:4000/api/v1/health/live || exit 1

ENTRYPOINT ["/app/infrastructure/docker/api-entrypoint.sh"]
