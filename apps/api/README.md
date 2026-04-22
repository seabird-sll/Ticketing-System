# Sll_ticketing backend

NestJS API for the Sll_ticketing platform. Powers the Flutter mobile app and the Next.js admin/web portal.

## Stack

- **NestJS 10** on **Fastify**
- **PostgreSQL 16** via **Prisma**
- **Redis 7** + **BullMQ** for queues
- **MinIO** (S3-compatible) for object storage
- **Firebase Admin** for FCM push
- **Pino** for structured logs, **Swagger** for API docs

## Quick start

Run these from the monorepo root (preferred):

```bash
pnpm install
pnpm docker:up
cp apps/api/.env.example apps/api/.env
pnpm prisma:generate
pnpm prisma:migrate:dev --name init
pnpm db:seed
pnpm dev:api
```

Or workspace-scoped:

```bash
pnpm --filter sll-ticketing-api prisma:generate
pnpm --filter sll-ticketing-api start:dev
```

Or from this directory:

```bash
cd apps/api
pnpm start:dev
```

- API:           http://localhost:3000/api/v1
- Health:        http://localhost:3000/api/v1/health
- Swagger:       http://localhost:3000/api/docs
- MinIO console: http://localhost:9001  (`minioadmin` / `minioadmin`)

Seeded super admin: `admin@sll.local` / `ChangeMe123!` — change in production.

## Scripts

Run from `apps/api/` (or prefix with `pnpm --filter sll-ticketing-api` from root).

| Command | Purpose |
|---|---|
| `pnpm start:dev` | Hot-reloading dev server |
| `pnpm build` | Compile to `dist/` |
| `pnpm start:prod` | Run compiled output |
| `pnpm lint` | ESLint with auto-fix |
| `pnpm format` | Prettier write |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | End-to-end tests |
| `pnpm prisma:migrate:dev` | Create + apply a dev migration |
| `pnpm prisma:migrate:deploy` | Apply pending migrations (CI/prod) |
| `pnpm prisma:studio` | Prisma Studio GUI |
| `pnpm db:seed` | Run seed script |

## Layout

```
src/
├── main.ts                  # bootstrap
├── app.module.ts
├── config/                  # env config + Joi schema
├── common/                  # filters, interceptors, guards, decorators, DTOs
├── shared/                  # prisma, logger, queue infra
└── modules/
    ├── auth/
    ├── users/
    ├── tickets/
    ├── attachments/         # MinIO presigned uploads
    ├── notifications/       # FCM via BullMQ
    ├── masters/             # companies, locations, departments
    ├── dashboard/           # cached stats
    └── feedback/
prisma/
├── schema.prisma
└── seed.ts
docs/                        # architecture, API, security, DB, scaling, deploy...
docker-compose.yml           # Postgres + Redis + MinIO + bucket init
Dockerfile                   # multi-stage production image
```

## Documentation

See [`docs/`](docs/) for the full design reference. Start with [ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Topic | Doc |
|---|---|
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| API conventions | [docs/API_DESIGN.md](docs/API_DESIGN.md) |
| Security | [docs/SECURITY.md](docs/SECURITY.md) |
| Database | [docs/DATABASE.md](docs/DATABASE.md) |
| File storage (MinIO) | [docs/FILE_STORAGE.md](docs/FILE_STORAGE.md) |
| Notifications | [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md) |
| Scalability | [docs/SCALABILITY.md](docs/SCALABILITY.md) |
| Deployment | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Observability | [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md) |
| Testing | [docs/TESTING.md](docs/TESTING.md) |
| Development | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) |
| Contributing | [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) |

## Related projects

- `../web/` — Next.js admin / web portal (sibling workspace in this monorepo)
- Flutter mobile app lives in a separate working tree

All share this API as the single source of truth. See the root [README](../../README.md) for monorepo-wide scripts.

## License

Proprietary — Seabird Logisolutions.
