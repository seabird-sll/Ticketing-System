# Deployment

> How this service goes from a commit to production traffic.

## Environments

| Env | Purpose | Data |
|---|---|---|
| `local` | Developer workstation | Synthetic |
| `dev` | Shared integration | Synthetic + fixtures |
| `staging` | Pre-prod, mirrors prod config | Anonymized prod snapshot |
| `production` | Customer traffic | Real |

No environment shares secrets or data with any other environment.

## Containerization

A multi-stage `Dockerfile` builds the app with Node 20-alpine. The runtime image runs as a non-root user and contains only:
- `dist/` (compiled app)
- `prisma/`
- production `node_modules`

Build locally:
```bash
docker build -t sll-ticketing-api:local .
```

## Local stack

`docker-compose.yml` starts Postgres, Redis, and MinIO (with an auto-created bucket). From the backend root:

```bash
docker compose up -d
npm install
cp .env.example .env
npm run prisma:migrate:dev
npm run db:seed
npm run start:dev
```

MinIO console is at http://localhost:9001 (`minioadmin`/`minioadmin`). Swagger at http://localhost:3000/api/docs.

## Production topology

```
          ┌──────────────┐
 Clients ─│ Load balancer│── TLS termination, WAF
          └──────┬───────┘
                 │
         ┌───────┴────────┐
         │ API nodes (≥2) │── stateless NestJS
         └───┬────────┬───┘
             │        │
    ┌────────┘        └────────┐
    ▼                          ▼
 PgBouncer → Postgres      Redis (cache + queue)
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
              BullMQ workers       MinIO (S3 API)
              (notifications,
               attachments)
```

Minimum viable production:
- 2 API nodes (HA).
- 1 Postgres primary + 1 standby (synchronous).
- 1 Redis primary + 1 replica (or managed Redis).
- 1 MinIO cluster (≥ 4 nodes for EC) or managed S3 equivalent.
- 1 worker node hosting BullMQ processors (or collocate on API nodes initially).

## Environment configuration

- All config comes from environment variables, validated by Joi on boot (fail fast).
- Secrets come from a secret manager (Vault / AWS Secrets Manager / Doppler / your choice), mounted as env vars or files.
- No secret is baked into the image. Rotating a secret is a restart, not a rebuild.

## Migrations in deployment

Run `prisma migrate deploy` as a **pre-deploy step** before rolling out new pods. Two strategies:

- **Job approach (preferred in Kubernetes):** a one-shot Job applies migrations; the Deployment rolls forward only after the Job succeeds.
- **Init container:** acceptable for small teams; ensures no pod starts with a stale schema.

Backwards compatibility:
- New code must work with the **previous** schema (for the brief window during rollout).
- Destructive migrations are split across releases (see [DATABASE.md](DATABASE.md)).

## Zero-downtime deploys

- Rolling updates with a small surge.
- Readiness probe hits `/api/v1/health` and must return 200 before traffic is sent.
- Shutdown: on SIGTERM, stop accepting new work, finish in-flight requests (Fastify), drain BullMQ workers (wait for active jobs), then exit. `enableShutdownHooks()` is on.
- Graceful window ≥ 30 seconds.

## CI/CD pipeline

Suggested GitHub Actions workflow:

1. **Lint + typecheck** — fast feedback.
2. **Unit tests** — `npm test`.
3. **Integration/e2e tests** — `npm run test:e2e` against an ephemeral Postgres + Redis + MinIO.
4. **Build Docker image** — tag with git SHA and branch.
5. **Scan image** — Trivy or equivalent; block on high/critical.
6. **Push to registry.**
7. **Deploy to staging** on merge to `main`; run smoke tests.
8. **Manual approval** → **deploy to production**.

Rule: never push to production from a laptop.

## Observability in production

- Structured JSON logs shipped to your log aggregator (Loki, Datadog, CloudWatch, etc.).
- Metrics scraped from a Prometheus endpoint (add `@willsoto/nestjs-prometheus` when ready).
- Traces via OpenTelemetry.
- Alerts on: 5xx rate, p95 latency, DB pool saturation, queue depth, queue failure rate, disk on MinIO.

## Secrets lifecycle

- **Creation:** generated in the secret manager, never mailed or Slack-posted.
- **Rotation:** quarterly for signing keys; immediately on any suspected compromise.
- **Revocation:** rotate + invalidate tokens (truncate `RefreshToken` for affected users).

## Disaster recovery

- **RPO** (recovery point objective): ≤ 5 minutes — achieved by PITR.
- **RTO** (recovery time objective): ≤ 1 hour — achieved by documented runbook and automation.
- **Drill:** quarterly. Restore a backup into a scratch environment, run smoke tests, document the result.

## Rollback

- Keep the last 5 image tags pinned and deployable.
- Rollback = deploy previous tag. Do **not** run the old app against a new schema; backward-compatible migrations make this safe.
- If rollback requires a schema downgrade, the migration was wrong — fix forward.

## Cost controls

- MinIO bucket lifecycle: expire intermediate processing artifacts after 7 days.
- Postgres: archive old `TicketStatusHistory` beyond 2 years if needed (rarely read).
- Redis: set sensible `maxmemory-policy` (e.g. `allkeys-lru`) on cache DB so it never blows up.
