# Sll_ticketing

Monorepo for the Sll_ticketing platform — a NestJS API and a Next.js admin/web portal, managed with **pnpm workspaces**.

## Structure

```
.
├── apps/
│   ├── api/              # NestJS 10 + Fastify + Prisma + BullMQ  (port 3000)
│   └── web/              # Next.js 15 + React 19 + Tailwind        (port 3001)
├── package.json          # top-level scripts + devDeps
├── pnpm-workspace.yaml   # workspace globs
├── .npmrc                # pnpm settings
├── .prettierrc
└── .gitignore
```

## Stack

**API** — NestJS on Fastify, PostgreSQL via Prisma, Redis + BullMQ, MinIO for object storage, Firebase Admin for FCM, Pino for logs, Swagger for docs.

**Web** — Next.js 15 App Router, React 19, Tailwind 3, TanStack Query, React Hook Form + Zod.

## Prerequisites

- Node.js 20+
- pnpm 9+  (`npm install -g pnpm`  or  `corepack enable && corepack prepare pnpm@latest --activate`)
- Docker (for Postgres, Redis, MinIO)

## Quick start

```bash
# 1. install all workspaces
pnpm install

# 2. start infrastructure (Postgres, Redis, MinIO)
pnpm docker:up

# 3. prepare the database
cp apps/api/.env.example apps/api/.env
pnpm prisma:generate
pnpm prisma:migrate:dev --name init
pnpm db:seed

# 4. prepare web env
cp apps/web/.env.local.example apps/web/.env.local

# 5. run both apps in parallel
pnpm dev
```

- API:           http://localhost:3000/api/v1
- Health:        http://localhost:3000/api/v1/health
- Swagger:       http://localhost:3000/api/docs
- Web:           http://localhost:3001
- MinIO console: http://localhost:9001  (`minioadmin` / `minioadmin`)

Seeded super admin: `admin@sll.local` / `ChangeMe123!` — change in production.

## Scripts

Run from the repo root.

| Command | Purpose |
|---|---|
| `pnpm dev` | Run API and web in parallel |
| `pnpm dev:api` | API only (hot reload) |
| `pnpm dev:web` | Web only |
| `pnpm build` | Build both apps |
| `pnpm build:api` / `build:web` | Build one app |
| `pnpm start:api` / `start:web` | Run a built app |
| `pnpm lint` | Lint all workspaces |
| `pnpm test` | Test all workspaces |
| `pnpm typecheck` | Typecheck all workspaces |
| `pnpm format` | Prettier write across `apps/` |
| `pnpm docker:up` / `docker:down` | Start/stop Postgres + Redis + MinIO |
| `pnpm prisma:generate` | Generate Prisma client |
| `pnpm prisma:migrate:dev` | Create + apply a dev migration |
| `pnpm prisma:migrate:deploy` | Apply pending migrations (CI/prod) |
| `pnpm prisma:studio` | Prisma Studio GUI |
| `pnpm db:seed` | Run seed script |

You can also run workspace-scoped scripts directly:

```bash
pnpm --filter sll-ticketing-api start:dev
pnpm --filter sll-ticketing-web dev
```

Or from inside a workspace folder:

```bash
cd apps/api && pnpm start:dev
cd apps/web && pnpm dev
```

## Why pnpm

- **Strict dependency isolation** — one workspace can't accidentally import another's deps (no phantom deps).
- **Content-addressable store** — disk-efficient, faster installs.
- **First-class workspaces** with `--filter` for targeted commands.
- `packageManager` field pins the version so CI and local machines match.

## Workspace docs

- [apps/api/README.md](apps/api/README.md) — API details and layout
- [apps/web/README.md](apps/web/README.md) — Web details and layout
- [apps/api/docs/](apps/api/docs/) — architecture, security, database, deployment, etc. Start with [ARCHITECTURE.md](apps/api/docs/ARCHITECTURE.md).

## Related projects

- `../sll_ticketing/` — Flutter mobile app (existing, separate working tree).

All apps share this API as the single source of truth.

## License

Proprietary — Seabird Logisolutions.
