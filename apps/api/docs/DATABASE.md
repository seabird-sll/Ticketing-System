# Database

> PostgreSQL via Prisma. Conventions for schema, migrations, and query patterns.

## Choice: PostgreSQL

- Strong ACID guarantees for ticketing workflows.
- Rich indexing (partial, GIN, BTree) for list/filter queries.
- JSON columns for flexible metadata without a full schema migration.
- Well-understood operationally, good cloud support.

## Choice: Prisma

- Type-safe queries end-to-end — the schema is the source of truth for TypeScript types.
- First-class migrations with a reviewable SQL artifact (`migrations/*.sql`).
- Simple to learn; leaves raw SQL escape hatches when needed.

## Naming conventions

- Table names: singular PascalCase in Prisma (`User`), mapped to `snake_case` plural by convention if customized via `@@map`. Keep the default unless a legacy schema requires otherwise.
- Column names: `camelCase` in Prisma, which maps to `snake_case` in SQL when using `@map`.
- Primary keys: `id UUID` (generated server-side via `uuid()`), never auto-increment integers.
- Timestamps: every table has `createdAt`, `updatedAt`. Soft-deletable tables add nullable `deletedAt`.

## IDs

UUIDv4 everywhere. Reasoning:
- No enumeration attacks (can't guess the next ticket ID).
- Safe to expose externally.
- Safe to merge data from multiple sources.
- Cost: slightly larger than BIGINT; not measurable at our scale.

## Soft deletes

- User-visible entities (`User`, `Ticket`) have `deletedAt` instead of hard delete.
- Queries filter `deletedAt: null` by default via Prisma middleware or explicit `where` clauses.
- Hard-delete only when legally required (GDPR erasure) and log the action in `AuditLog`.

## Status history

Never overwrite state-only fields silently. `Ticket.status` is the current value; every transition is also recorded in `TicketStatusHistory`. This gives us:
- An audit trail for free.
- A timeline for the UI.
- The ability to reconstruct activity feeds.

## Indexes

Rules of thumb:
- Index every column used in a `WHERE` for lists.
- Compound indexes go from **most selective to least selective**.
- Always index foreign keys used in joins.
- Partial indexes for `deletedAt IS NULL` if soft-delete queries are hot.

Present indexes:
- `Ticket (createdById, createdAt)` — user's ticket list.
- `Ticket (status, createdAt)` — status-filtered lists and dashboard counts.
- `Ticket (assignedToId)` — assignee queries.
- `TicketStatusHistory (ticketId, createdAt)` — timeline.
- `RefreshToken (userId, revokedAt)` — rotation checks.
- `AuditLog (entityType, entityId)` — audit lookups.

## Transactions

- Multi-statement writes that must be atomic use `prisma.$transaction(async (tx) => ...)`.
- Example: ticket status update + status history insert.
- Never emit domain events inside a transaction — fire after commit so subscribers don't race with uncommitted rows.

## Migrations

- **Never** modify the database by hand in any environment.
- `prisma migrate dev` in development generates a migration file. Commit it.
- `prisma migrate deploy` in CI/CD applies pending migrations to staging/prod.
- Every migration is reviewed in PR. Destructive migrations (drop column, rename column) require an explicit approval note and, in production, a two-phase rollout:
  1. Add new column, write to both, read from new.
  2. Backfill and switch reads.
  3. Remove old column in a follow-up migration.

## Seeding

- `prisma/seed.ts` seeds roles and a super admin on first run.
- Master data (companies, locations, departments) is seeded per environment.
- Seed is idempotent — safe to re-run.

## Query patterns to avoid

- **N+1:** use `include` or `select` to fetch related rows. Monitor query logs for repeated queries per request.
- **Unbounded lists:** every `findMany` without `take` is a bug. Use pagination.
- **SELECT \*** — always use `select` to return only the columns the endpoint needs.
- **Blind `updateMany`** — verify the `where` is correctly scoped.

## Connection pooling

- In development: Prisma's default pool is fine.
- In production: put **PgBouncer** in front of Postgres in transaction-pooling mode for horizontal scalability. Prisma works with PgBouncer as long as prepared statements are disabled (`?pgbouncer=true`) in the connection string.

## Backup and recovery

- Daily automated snapshot with ≥ 30-day retention.
- Point-in-time recovery (PITR) enabled — target RPO ≤ 5 minutes.
- Restore drill at least quarterly. A backup you haven't restored is a myth.

## Data retention

- Refresh tokens past expiry: purged nightly by a BullMQ scheduled job.
- `AuditLog`: retained indefinitely by default; can be archived to cold storage after 12 months.
- Soft-deleted users: retained per policy, then hard-deleted and audit-logged.

## JSON columns

- Use for **flexible metadata** that doesn't need to be queryable.
- If you need to filter or index into it, promote fields to columns.
- Example: `Attachment.variants` stores thumbnail keys and sizes — never queried individually.
