# Security

> Non-negotiable security rules and the reasoning behind each.

## Threat model

- Adversary: authenticated users attempting to access others' data, unauthenticated users attempting brute force, external attackers probing endpoints.
- Assets: ticket content (may contain customer PII), user credentials, session tokens, uploaded files.
- Trust boundary: the API. Frontends (Flutter, Next.js) and mobile devices are **not trusted**.

## Authentication

- **Password hashing:** argon2id with default parameters — never plain bcrypt, never SHA.
- **JWT access tokens:** 15 minute TTL, HS256 signed with `JWT_ACCESS_SECRET` (minimum 32 chars, high entropy).
- **JWT refresh tokens:** 7 day TTL, stored server-side, **rotated on every use**. Old token is revoked immediately on refresh — if the same refresh token is used twice, treat it as a compromise signal and revoke all tokens for that user.
- **Biometric flow:** credentials stay on-device in secure storage; the server never sees biometrics. Biometric unlock just triggers a normal `/auth/login`.

## Authorization (RBAC)

Roles (matching the existing Flutter app):
`SUPER_ADMIN`, `ADMIN`, `SENIOR_EXEC`, `EXEC`, `CUSTOMER`, `VENDOR`.

Rules:
1. Role checks happen in **both** a guard (`RolesGuard`) **and** the service layer. The guard is a coarse filter; the service enforces the fine-grained rule (ownership, tenant scope). Never rely on the guard alone.
2. Customers and vendors only see rows where `createdById == user.sub`. Enforced in `TicketsService.buildScopeFilter`.
3. Staff roles see all rows in their tenant. Cross-tenant access is always forbidden.
4. Any query that returns another user's data must have a passing scope check — add a test that proves it.

## Input validation

- `ValidationPipe` is global with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- Every DTO has validators on every field — no field is untyped or unvalidated.
- Never pass request bodies straight to Prisma. Map DTO → domain input in the service.
- Reject unknown properties with 400.

## Transport security

- TLS terminates at the load balancer / reverse proxy. Never run HTTP in production.
- `helmet` sets secure headers. CSP is configurable per deployment.
- Cookies (if introduced) must be `Secure`, `HttpOnly`, `SameSite=Lax`.

## CORS

- `CORS_ORIGINS` is an explicit allowlist — never `*` in production.
- Credentials allowed only when needed.

## Rate limiting

- Global: 60 req / 60 s per IP via `@nestjs/throttler`.
- `/auth/login`: 5 per minute — brute-force defense.
- `/auth/forgot-password` and `/auth/verify-otp`: 3–5 per minute.
- Fastify trust proxy is enabled so IP-based limits work behind a load balancer.

## Secrets

- All secrets come from env vars validated by Joi at boot. Missing or weak secrets → fail to start.
- **Never commit secrets.** `.env` is gitignored; `.env.example` is the template.
- In production, secrets come from AWS Secrets Manager / HashiCorp Vault / equivalent. Rotate at least quarterly.
- Firebase service account JSON is mounted as a secret file, not env-embedded.

## SQL injection

- Prisma parameterizes all queries. Never use `$queryRaw` without explicit `Prisma.sql` tagged template and parameter binding.
- Never concatenate user input into a query.

## File uploads

- Uploads go through pre-signed MinIO URLs, never through the API body. See [FILE_STORAGE.md](FILE_STORAGE.md).
- Allowed MIME types are enforced at presign time.
- Max size 25 MB (configurable).
- Files are not served publicly — all reads go through pre-signed GET URLs authorized by the API.
- Object keys are UUID-based — no predictable paths.

## Logging and PII

- Authorization headers and cookies are redacted by Pino.
- Never log raw passwords, tokens, OTPs, or request bodies of `/auth/*` endpoints.
- Log email only when necessary for investigation; otherwise log `userId`.

## Audit log

- `AuditLog` table captures sensitive actions: role changes, ticket reopens, user deactivation, admin-initiated status changes.
- Append-only — never UPDATE or DELETE rows.
- Include `actorId`, `action`, `entityType`, `entityId`, `ip`, `userAgent`, `metadata`.

## Dependency hygiene

- `npm audit` runs in CI; PRs that introduce high/critical vulnerabilities are blocked.
- Lockfile is committed.
- No unmaintained packages — check last-publish date before adding.

## Security headers (via Helmet)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security` (set at the load balancer)
- CSP configured per deployment.

## OTP storage

- OTPs are **hashed** before storage (argon2).
- Single-use; `consumedAt` set on first successful verification.
- TTL of 10 minutes.
- Attempt counter incremented on each wrong guess; lock after 5 attempts.

## Third-party webhook verification

Not in scope yet, but when added: every webhook must verify an HMAC signature and an anti-replay timestamp within a small window.

## Incident playbook

When a compromise is suspected:
1. Rotate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. This invalidates all tokens.
2. Run `UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL`.
3. Force password reset for affected users.
4. Review `AuditLog` for the affected entities.
5. Post-mortem: what allowed it, what would have detected it sooner.
