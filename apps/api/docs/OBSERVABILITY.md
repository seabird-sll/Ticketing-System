# Observability

> You can't operate a service you can't see. Three pillars: logs, metrics, traces.

## Logs

- **Structured JSON** via Pino (through `nestjs-pino`).
- Every log entry carries `level`, `time`, `msg`, `requestId`, and contextual fields.
- Secrets (`authorization`, `cookie`) are redacted by configuration.
- Pretty-printed only in dev (`LOG_PRETTY=true`).

### Log levels

| Level | Use |
|---|---|
| `fatal` | Process is about to exit |
| `error` | Unhandled exceptions, 5xx responses |
| `warn` | 4xx responses with interesting context, degraded conditions |
| `info` | Lifecycle events, state changes worth seeing |
| `debug` | Developer-only details; off in production |
| `trace` | Very verbose; only when debugging a specific issue |

### What to log

- Every inbound request (method, url, status, duration, requestId, userId if auth'd). Handled by `pino-http`.
- Every outbound call (DB query in debug, FCM, MinIO) at `info` with latency.
- Business-significant events (ticket created, status changed, role changed) at `info`.
- **Never** log passwords, OTPs, tokens, or raw request bodies from `/auth/*`.

### Request correlation

- `x-request-id` is generated if absent and propagated to every log line in that request.
- Clients should echo it back when reporting bugs.

## Metrics

Wire up `@willsoto/nestjs-prometheus` when ready. Minimum set:

### HTTP
- `http_requests_total{method, route, status}` (counter)
- `http_request_duration_seconds{method, route, status}` (histogram)

### Business
- `tickets_created_total{status, priority}`
- `tickets_status_changed_total{from, to}`
- `notifications_sent_total{channel, status}`

### Infra
- `db_pool_active`, `db_pool_idle`, `db_pool_waiting`
- `queue_jobs_active{queue}`, `queue_jobs_failed{queue}`, `queue_jobs_completed{queue}`
- `event_loop_lag_seconds`
- Node.js process metrics (memory, CPU, gc) — from `prom-client` defaults.

### Alerting

Alert on **symptoms**, not causes. Page on:
- 5xx rate > 1% over 5 min.
- p95 latency on `/tickets` > 500 ms over 5 min.
- Queue failure rate > 5% over 10 min.
- DB pool waiters > 0 for more than 1 min.
- MinIO disk usage > 80%.

## Tracing

OpenTelemetry. Each request becomes a span; child spans for DB queries, MinIO calls, FCM calls, queue enqueues.

Critical wins:
- "Why is `GET /tickets/:id` slow?" → span view shows one N+1 query.
- "What happened to the job that never delivered?" → trace from request through event emit, queue enqueue, worker pickup, FCM send.

Export to your vendor of choice (Jaeger, Tempo, Datadog, Honeycomb).

## Health checks

- `GET /api/v1/health` — returns 200 only if Postgres is reachable. Used by load balancer liveness/readiness.
- Add `redis` and `minio` checks before production go-live.

## Runbooks

Every alert links to a runbook that answers:
1. What does this mean?
2. What should I check first?
3. What is the safe mitigation?
4. Who owns the service?

Store runbooks in-repo under `docs/runbooks/` (future) so they version with the code.

## Debugging a live incident

1. Open the dashboard. What changed at the start of the anomaly?
2. Filter logs for `error` level in the affected window. Look for a common `requestId` pattern.
3. Check recent deploys. Rollback is usually faster than a fix.
4. Check the queue depth and DB pool — the incident's **cause** and **symptom** are rarely the same service.
5. File an incident. Take notes as you go. Review in a blameless post-mortem.

## Cost-awareness

Observability isn't free — every log line is a byte, every metric cardinality explosion is a bill.
- Keep structured logs tight; don't log giant JSON blobs.
- Avoid unbounded label values (user IDs as metric labels = cardinality explosion). Use traces for per-user investigation.
- Sample traces in high-traffic environments (e.g., 1%).
