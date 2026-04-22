# API Design

> Conventions every endpoint must follow.

## Base URL and versioning

- Base: `https://api.sll_ticketing.example.com`
- Path shape: `/{prefix}/{version}/{resource}` — e.g., `/api/v1/tickets`
- `prefix` is `api` by default, configured via `API_PREFIX`.
- Versioning is **URI-based** (`v1`, `v2`). Never break an existing version; add a new one.

## HTTP method conventions

| Method | Use |
|---|---|
| `GET` | Retrieve; idempotent; no body |
| `POST` | Create or trigger an action |
| `PUT` | Full replace (rarely used) |
| `PATCH` | Partial update |
| `DELETE` | Remove (prefer soft-delete in service layer) |

## Status codes

| Code | When |
|---|---|
| 200 | Successful GET/PATCH/DELETE with body |
| 201 | Successful resource creation |
| 202 | Async accepted (e.g., OTP requested) |
| 204 | Success with no body (e.g., logout) |
| 400 | Validation error or bad request |
| 401 | Missing or invalid authentication |
| 403 | Authenticated but not authorized |
| 404 | Resource does not exist (or is not visible to caller) |
| 409 | Conflict (unique constraint, state mismatch) |
| 422 | Semantic validation failure |
| 429 | Rate-limited |
| 500 | Unexpected server error |

## Response envelope

Every response uses a consistent envelope. Clients parse once and route.

**Success:**
```json
{
  "success": true,
  "data": { ... },
  "meta": { "nextCursor": "uuid", "limit": 20 }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "code": "VALIDATION_ERROR",
    "message": "Email is invalid",
    "details": [{"field": "email", "constraint": "isEmail"}],
    "path": "/api/v1/auth/login",
    "method": "POST",
    "requestId": "9e4f2c1d-...",
    "timestamp": "2026-04-22T10:12:43.902Z"
  }
}
```

Every response carries an `x-request-id` header. Clients should log it and include it in bug reports.

## Error codes

Define stable, snake-screaming-case error codes. Never change an existing code — add new ones.

- `VALIDATION_ERROR`, `AUTH_INVALID_CREDENTIALS`, `AUTH_EXPIRED_TOKEN`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `UNSUPPORTED_MEDIA_TYPE`, `FILE_TOO_LARGE`, `INTERNAL_ERROR`.

## Authentication

- Bearer JWT on `Authorization: Bearer <token>`.
- Access tokens are short-lived (default 15m).
- Refresh tokens are longer-lived (default 7d) and are **rotated** on every use — old refresh tokens are revoked.
- Stateless verification for access tokens; refresh tokens are looked up in the database to enable revocation.

## Pagination

**Cursor-based** only (never offset for large lists).

Request:
```
GET /api/v1/tickets?limit=20&cursor=<id>
```

Response:
```json
{ "success": true, "data": [...], "meta": { "nextCursor": "uuid-or-null", "limit": 20 } }
```

Default `limit` is 20; maximum is 100. Clients pass the server-returned `nextCursor` on the next call. Null means end of list.

## Filtering and sorting

- Filters use query params: `?status=OPEN&priority=HIGH`.
- Allowed filter fields are whitelisted per endpoint.
- Sorting is **not** client-controlled by default — endpoints return a natural order (usually `createdAt DESC`). Expose sort only when needed via `?sort=field:dir`.

## Idempotency

For POST endpoints that can be retried (ticket creation, notifications, payments), clients may send an `Idempotency-Key: <uuid>` header. Server stores the key with the result and returns the same response for repeated requests within a window.

Mandatory on: `POST /tickets` (already wired via `Idempotency-Key` header in the controller).

## Validation

- Every request body is a DTO class with `class-validator` decorators.
- Global `ValidationPipe` is configured with `whitelist: true` and `forbidNonWhitelisted: true` — unknown fields are rejected, not silently ignored.
- Use `@Type(() => Number)` / `@Type(() => Date)` for query param coercion.

## Content types

- Request/response bodies are `application/json`.
- File uploads go through **pre-signed MinIO URLs**, not through the API. See [FILE_STORAGE.md](FILE_STORAGE.md).

## Rate limiting

- Global default: 60 req / 60s per IP (configurable via `THROTTLE_TTL`, `THROTTLE_LIMIT`).
- Per-route overrides on sensitive endpoints (`/auth/login`, `/auth/forgot-password`) using `@Throttle(...)`.

## OpenAPI

- Swagger UI is exposed at `/api/docs` in non-production.
- Every controller uses `@ApiTags`, `@ApiBearerAuth`, and DTOs decorated with `@ApiProperty` where necessary.
- Export the OpenAPI JSON in CI so the Flutter/Next.js clients can generate types.

## Deprecation policy

- Never remove a field from a `v1` response. Add new fields; mark old ones as deprecated in the OpenAPI spec.
- Breaking changes require a new URI version (`v2`).
- A version is supported for **at least 6 months** after deprecation is announced.

## Endpoint catalog (v1)

```
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
POST   /auth/forgot-password
POST   /auth/verify-otp
POST   /auth/reset-password

GET    /users/me

GET    /tickets                     (paginated, filtered by RBAC scope)
POST   /tickets                     (supports Idempotency-Key)
GET    /tickets/:id
PATCH  /tickets/:id/status
POST   /tickets/:id/reopen
GET    /tickets/:id/history

POST   /attachments/presign
POST   /attachments/confirm
GET    /attachments/:id/url

GET    /tickets/:ticketId/feedback
POST   /tickets/:ticketId/feedback

GET    /masters/companies
GET    /masters/locations?companyId=
GET    /masters/departments?companyId=

GET    /dashboard/stats

GET    /health
```
