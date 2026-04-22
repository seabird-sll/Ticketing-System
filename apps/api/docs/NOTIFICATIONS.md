# Notifications

> Outbound push and (later) email, delivered reliably via queues.

## Current channels

- **FCM** — push notifications to Android, iOS, and Web via Firebase Cloud Messaging.
- **In-app** — persisted `Notification` rows readable by the mobile/web client.
- **Email** — planned; when added, goes through the same queue-based pattern.

## Why a queue

Sending notifications on the request path is a bad idea:
- FCM adds 100–1000 ms to every write.
- Transient FCM failures would surface as user-facing errors.
- Retries are impossible inside an HTTP handler.

Instead, the write path **emits a domain event**. A listener enqueues a BullMQ job. A worker sends the push and retries on failure.

```
Controller → Service → emit('ticket.status_changed')
                          ↓
                   NotificationsListener
                          ↓
                  BullMQ queue 'notifications'
                          ↓
                  NotificationsProcessor
                          ↓
                     FcmService.send
                          ↓
                     Persist Notification row
```

## Event catalog

| Event | Triggers notification to |
|---|---|
| `ticket.created` | Creator (confirmation) + assigned staff (if any) |
| `ticket.status_changed` | Ticket creator |
| `ticket.reopened` | Assigned staff and creator |
| `ticket.resolved` | Creator (prompt to rate) |

Adding a new notification is a new listener, not changes to the emitter.

## Retry and backoff

- `attempts: 5`, exponential backoff starting at 2 s.
- After all attempts exhausted, the job remains in the `failed` set for inspection.
- A scheduled sweep moves ancient failed jobs to an archive (future work).

## Idempotency

The `Notification` row is persisted **after** a successful FCM send. If the same job runs twice (retry after partial failure), we accept a small chance of a duplicate push — FCM is best-effort anyway. If de-dup is ever required, gate inserts on a `(userId, event_id)` unique key.

## Device tokens

- Stored in `DeviceToken`, unique on `token`.
- A user can have many tokens (multiple devices).
- On login, the client sends `fcmToken` and `platform`. Server upserts and updates `lastSeenAt`.
- Stale tokens: Firebase returns `registration-token-not-registered` on send; the worker deletes the token.
- Periodic sweep removes tokens where `lastSeenAt < now() - 90d`.

## Payload shape

All pushes share a consistent structure:

```json
{
  "notification": { "title": "...", "body": "..." },
  "data": {
    "ticketId": "...",
    "event": "ticket.status_changed",
    "status": "RESOLVED"
  }
}
```

- `notification.*` is what the OS displays when the app is backgrounded.
- `data.*` is only strings, delivered to the app to trigger navigation or UI updates.

## In-app notifications

The `Notification` table is the source of truth for what the user can see in their in-app feed:
- `readAt` distinguishes read vs unread.
- An endpoint like `GET /notifications` (not yet scaffolded) paginates them, and `PATCH /notifications/:id/read` marks one read.

## Silent pushes

For updates that shouldn't alert the user (ticket count change, background sync), send a data-only push with no `notification` block. The mobile client handles it silently.

## Email (when added)

Use the same queue/event pattern:
- New queue `emails` with `NodeMailer` or a transactional provider (SendGrid / Postmark / SES).
- Template rendering (Handlebars or MJML) in the worker.
- Attach an unsubscribe link for non-transactional emails (none yet).

## Testing

- `FcmService.send` is mocked in unit tests.
- Integration tests assert that an event → a job is enqueued with the expected payload.
- Manual e2e: configure a real FCM project for the `dev` env; smoke test on a real device.
