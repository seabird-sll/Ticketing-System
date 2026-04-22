# Scalability

> How to keep the system fast and responsive as load grows, without premature complexity.

## Scaling axes

1. **Vertical** — bigger instance, more DB resources. Simple, expensive, capped.
2. **Horizontal** — more API nodes behind a load balancer. Cheap per unit, requires stateless services.
3. **Decoupling** — move work off the request path (queues, caches). Highest leverage at our size.

Do **decoupling first, horizontal second, vertical last**.

## Stateless services

The API process holds **no** mutable state. Everything lives in:
- PostgreSQL (durable state)
- Redis (ephemeral shared state: rate limits, cache, queue)
- MinIO (object storage)

Consequences:
- Any node can serve any request.
- Scaling to N nodes is a deployment change, not a code change.
- Restart/redeploy loses nothing.

## Horizontal scaling

- Load balancer → N API nodes.
- Session affinity **not required**.
- Per-node concurrency is bounded by Fastify and the DB connection pool — tune both together.

## Database scaling

Order of operations:
1. **Index properly.** 90% of "slow DB" is a missing index.
2. **Add PgBouncer** in transaction-pooling mode when you need > ~50 app connections.
3. **Add a read replica** for reporting and heavy read queries. Point `dashboard` and reporting services at the replica; writes and recent reads stay on primary.
4. **Partitioning** (by `createdAt` month or by tenant) when a table grows past ~100M rows.

Never skip ahead. A replica doesn't help if your query is doing a sequential scan.

## Caching

Layers, cheapest first:

1. **In-process cache** — small, short-lived, per-node (see `DashboardService`). Good for values computed from DB state that can be stale for seconds.
2. **Redis cache** — shared across nodes. Good for user-scoped data, rate-limit counters, lookup masters. Use meaningful keys: `cache:dashboard:user:{id}`.
3. **CDN** — for public static assets (none yet; add if web app grows).

Cache invalidation rules:
- Prefer **short TTLs** (30–120s for dashboard-like data). Simpler than precise invalidation.
- If write-through invalidation is needed, invalidate on the write path, not the read path.
- Never cache authorization decisions.

## Queues and async work

Heavy or flaky work goes to BullMQ:
- Push notifications (FCM can be slow; queue so the user's write returns fast).
- Image compression / thumbnailing (CPU-bound).
- Email (flaky upstream).
- Report exports (long-running).

Queue guarantees:
- Retries with exponential backoff.
- Failed jobs remain visible for debugging (`removeOnFail: 500`).
- Dead-letter handling is surfaced via metrics.

## Dashboard counts

Naive: `SELECT COUNT(*) FROM tickets WHERE status = 'OPEN'` runs on every request → DB scans rise with users.

Options, in order:
1. **Indexed count + in-process cache (30s)** — our current choice. Fine to ~10k tickets.
2. **Materialized counter rows** — `TicketStats` table updated on write. Precise, cheap to read, more code.
3. **Event-driven counter** — listener on `ticket.*` events updates a Redis hash. Eventual consistency.

Choose based on actual read load.

## File delivery

- Uploads never transit the API — pre-signed PUT to MinIO.
- Downloads either go through MinIO directly (public prefix) or via pre-signed GET issued by the API after an ACL check. Default to **authorized pre-signed GET** for private tenant data.
- API never streams file bytes.

## Rate limiting

Rate limits are both a security control **and** a scaling control.
- Burst limits: short window, low count — kills abuse.
- Sustained limits: longer window, higher count — fair-use.
- Per-user limits on expensive endpoints (report export) prevent one user from starving others.

## Read and write hotpaths

Tune the ticketing hotpaths first:
- `GET /tickets` — indexed by `(createdById, createdAt)` and `(status, createdAt)`. Cursor pagination. No `include` heavier than needed.
- `POST /tickets` — single insert; history row written in same transaction; event emitted post-commit.
- `PATCH /tickets/:id/status` — transaction: update status + insert history row.
- `GET /dashboard/stats` — cached per-user 30s.

## Observability-driven scaling

Never scale blind. Before adding a node:
- Check p50/p95/p99 latency per endpoint.
- Check DB pool saturation.
- Check queue depths.
- Check event loop lag.

If the fix is "add a node", you should be able to point at one of those four graphs. Otherwise you're masking a bug with hardware.

## Capacity planning quick table

| Load | Hot spots | Action |
|---|---|---|
| < 100 RPS | none | single API node is fine |
| 100–1k RPS | DB pool, FCM send | add replica, move FCM to dedicated worker |
| 1k–10k RPS | API CPU, DB writes | horizontal scale API; PgBouncer; partition large tables |
| > 10k RPS | everything | extract microservices as needed |
