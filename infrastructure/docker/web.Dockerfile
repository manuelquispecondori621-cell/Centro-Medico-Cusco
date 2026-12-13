# Multi-stage Dockerfile para @clinica/web (Next.js App Router Standalone - LAN)
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10.34.10
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/validations/package.json ./packages/validations/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile --filter @clinica/web...

FROM deps AS builder
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_BUILD_STANDALONE=true
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm --filter @clinica/shared build \
  && pnpm --filter @clinica/validations build \
  && pnpm --filter @clinica/web build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV TZ=America/Lima
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN apk add --no-cache curl tzdata

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -f http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "apps/web/server.js"]
