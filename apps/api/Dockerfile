# Build from the MONOREPO ROOT, not from apps/api/:
#   docker build -f apps/api/Dockerfile -t sll-ticketing-api .

FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

FROM base AS builder
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile --filter sll-ticketing-api...
COPY apps/api ./apps/api
RUN pnpm --filter sll-ticketing-api prisma:generate \
 && pnpm --filter sll-ticketing-api build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
# Copy manifests (same set as builder so the lockfile resolves)
COPY --from=builder /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/package.json /repo/.npmrc ./
COPY --from=builder /repo/apps/api/package.json ./apps/api/
COPY --from=builder /repo/apps/web/package.json ./apps/web/
# Prod-only install (skip scripts — prisma client is copied below)
RUN pnpm install --frozen-lockfile --filter sll-ticketing-api --prod --ignore-scripts
# Build output + prisma schema + generated client
COPY --from=builder /repo/apps/api/dist ./apps/api/dist
COPY --from=builder /repo/apps/api/prisma ./apps/api/prisma
COPY --from=builder /repo/apps/api/node_modules/.prisma ./apps/api/node_modules/.prisma
EXPOSE 3000
USER node
WORKDIR /app/apps/api
CMD ["node", "dist/main.js"]
