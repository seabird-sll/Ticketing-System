# docs/

Central reference for how this service is designed, built, and operated.

## Read first

- [ARCHITECTURE.md](ARCHITECTURE.md) — layout, modules, request lifecycle, domain events.
- [API_DESIGN.md](API_DESIGN.md) — REST conventions, response envelope, versioning, error codes.
- [SECURITY.md](SECURITY.md) — authentication, RBAC, input validation, secrets.

## Data and storage

- [DATABASE.md](DATABASE.md) — Postgres + Prisma conventions, indexes, migrations.
- [FILE_STORAGE.md](FILE_STORAGE.md) — MinIO upload/download flow via pre-signed URLs.
- [NOTIFICATIONS.md](NOTIFICATIONS.md) — FCM delivery via BullMQ, event-driven dispatch.

## Run and scale

- [DEVELOPMENT.md](DEVELOPMENT.md) — local setup, daily workflow, debugging.
- [TESTING.md](TESTING.md) — test pyramid, what to test, what not to.
- [SCALABILITY.md](SCALABILITY.md) — caching, queues, horizontal scaling, capacity planning.
- [DEPLOYMENT.md](DEPLOYMENT.md) — Docker, rolling deploys, CI/CD, DR.
- [OBSERVABILITY.md](OBSERVABILITY.md) — logs, metrics, traces, alerts.

## Collaboration

- [CONTRIBUTING.md](CONTRIBUTING.md) — branches, commits, PRs, style.
