# Development

> How to run, debug, and iterate on the backend locally.

## Prerequisites

- Node.js 20+
- pnpm 9+  (`npm install -g pnpm`  or  `corepack enable`)
- Docker (for Postgres, Redis, MinIO)

## First-time setup

```bash
# From the repo root (monorepo):
pnpm install
pnpm docker:up                         # Postgres + Redis + MinIO
cp apps/api/.env.example apps/api/.env
pnpm prisma:generate
pnpm prisma:migrate:dev --name init
pnpm db:seed
pnpm dev:api                           # or: pnpm dev  (api + web in parallel)
```

Verify:
- API:           http://localhost:3000/api/v1/health
- Swagger:       http://localhost:3000/api/docs
- MinIO console: http://localhost:9001 (`minioadmin` / `minioadmin`)
- Prisma Studio: `pnpm prisma:studio`

## Daily workflow

```bash
# Update deps after pulling
pnpm install

# Apply any new migrations
pnpm prisma:migrate:dev

# Run with hot reload (from repo root)
pnpm dev:api
```

## Creating a new endpoint

1. Add the route in the appropriate module's controller.
2. Add a DTO class with `class-validator` decorators.
3. Implement logic in the service — not in the controller.
4. Enforce RBAC scope in the service (not only the guard).
5. Add a unit test for the service.
6. Add an e2e test for the full request path.
7. Document it in [API_DESIGN.md](API_DESIGN.md) endpoint catalog if it's public.

## Creating a new module

Templates follow the `auth` and `tickets` modules. Structure:

```
src/modules/<name>/
├── <name>.module.ts
├── <name>.controller.ts
├── <name>.service.ts
├── dto/
├── events/           # if the module emits domain events
└── <name>.service.spec.ts
```

Rule: a new module is **imported** by `AppModule`, never registered globally.

## Database changes

1. Edit `prisma/schema.prisma`.
2. `pnpm prisma:migrate:dev --name <short_description>` — generates a migration and regenerates the client.
3. Review the SQL in `prisma/migrations/<timestamp>_<name>/migration.sql`.
4. Commit both the schema change **and** the migration file.
5. Update seed data if needed.

## Working with queues

- Jobs are enqueued from services via `@InjectQueue`.
- Processors live in the module that owns the queue.
- When debugging, open a Redis CLI or use a BullMQ UI tool (`bull-board`) to inspect job state.

## Running tests

From inside `apps/api/`:

```bash
pnpm test             # unit
pnpm test:watch       # unit, watch mode
pnpm test:cov         # unit with coverage
pnpm test:e2e         # end-to-end, requires docker compose up
```

See [TESTING.md](TESTING.md) for test strategy.

## Linting and formatting

```bash
pnpm lint             # ESLint, auto-fix
pnpm format           # Prettier
```

Pre-commit hook (Husky, not yet wired up — recommended): run lint-staged to enforce both before commit.

## Debugging

- VSCode: a `launch.json` entry runs `pnpm start:debug` with inspector attached. Set breakpoints in TS.
- Pino logs are pretty-printed locally (`LOG_PRETTY=true`). In prod, logs are JSON.
- Add a `debugger;` statement or use `this.logger.debug(...)` — never `console.log`.
- Every request has an `x-request-id` header; grep logs by that ID to trace a request end-to-end.

## Common tasks

**Reset the database** (dev only):
```bash
pnpm prisma:migrate:dev --reset
pnpm db:seed
```

**Force-create a user for testing:**
```bash
# Use Prisma Studio, or run an ad-hoc script in scripts/
```

**Clear a Redis queue:**
```bash
docker exec -it sll-redis redis-cli FLUSHDB
```

## Conventions

- Commit messages follow Conventional Commits: `feat(tickets): ...`, `fix(auth): ...`, `chore: ...`.
- PRs target `main`. Squash-merge with a clean title and body.
- Keep PRs small. A PR that touches more than ~10 files should usually be split.

## Debugging tips specific to this project

- **"User not found" after login:** check `userRoles` — a user without any role will pass auth but fail RBAC checks unpredictably. Assign a role.
- **FCM sends silently fail:** check `FCM_*` env vars are set and the private key has literal newlines (escaped `\n` in env is replaced at runtime).
- **MinIO presigned URLs return 403:** ensure `MINIO_USE_PATH_STYLE=true` and the endpoint matches exactly (including protocol and port).
- **Slow `GET /tickets`:** `EXPLAIN` the query in psql. The `(createdById, createdAt)` and `(status, createdAt)` indexes should be used — if not, check for case-sensitivity mismatches in filter values.
