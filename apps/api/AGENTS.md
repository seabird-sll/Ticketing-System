# Backend API development workflow

**This file is a contract.** When asked to create or modify an API endpoint, follow every step below in order. Do not skip. Each step has caught real bugs in prior work.

Related docs (read when relevant): [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [docs/API_DESIGN.md](docs/API_DESIGN.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/TESTING.md](docs/TESTING.md).

---

## 0. Before coding: respond with a plan

For any non-trivial endpoint, respond to the user with a short plan BEFORE writing code:

```
Module:    <existing module or new>
Endpoint:  METHOD /api/v1/<path>
Request:   <DTO fields + validators>
Response:  <shape>
Auth:      <guard + roles>
Side fx:   <DB writes, queue jobs, events, notifications>
Threats:   <brute force / enumeration / replay / etc.>
Tests:     <N unit, N e2e>
Migration: <none | description>
```

Wait for approval. Proceed only when the user confirms.

Trivial edits (typo, doc fix, rename) skip this step.

## 1. Schema changes (if any)

- Edit `prisma/schema.prisma`.
- Run `pnpm prisma:migrate:dev --name <short_description>` from the repo root.
- Review the generated SQL. Check for dropped columns, missing indexes, unintended renames.
- Commit schema + migration together in the same change.

## 2. Implement in this order: DTO → Service → Controller → Module

### DTO (`src/modules/<name>/dto/`)
- One class per request shape, one per response if non-trivial.
- Every field gets a `class-validator` decorator. No implicit trust of payload.
- Add `@ApiProperty` (or `@ApiPropertyOptional`) for Swagger.
- Use `@Transform` / `@Type` where coercion is needed; never rely on JS truthiness.

### Service (`<name>.service.ts`)
- Pure business logic — no HTTP, no Request/Response types.
- Enforce authorization HERE, not only in the guard. Example: ticket service verifies `ticket.createdById === user.id OR user.role === ADMIN` before returning.
- Use the injected `Logger` — never `console.log`.
- Throw typed exceptions from `src/common/` (or Nest built-ins). Never throw strings.
- Wrap multi-step DB mutations in `prisma.$transaction`.
- Side effects (queue enqueue, event emit, audit log) happen AFTER the DB commit.

### Controller (`<name>.controller.ts`)
- Thin. Binds the route, validates (via pipes), calls the service, returns the result.
- No business logic. No direct Prisma calls.
- Decorate with `@UseGuards(JwtAuthGuard)`, `@Roles(...)`, `@Throttle(...)` as applicable.
- Swagger: `@ApiOperation`, `@ApiResponse({ status, type })`, `@ApiBearerAuth()`.

### Module
- Register the controller and service in the module.
- Import the module into `AppModule`. Never register providers globally unless truly cross-cutting.

## 3. Security checklist — every endpoint, every time

- [ ] Input validation active (global `ValidationPipe` + DTO decorators).
- [ ] AuthN: `JwtAuthGuard` applied unless the endpoint is explicitly public (document why).
- [ ] AuthZ: role check AND resource-ownership check where applicable.
- [ ] Rate limiting (`@Throttle`) on: login, register, password reset, OTP, file upload, anything expensive.
- [ ] No secrets, tokens, or PII beyond user ID in logs.
- [ ] No user enumeration: login/forgot-password/reset return indistinguishable responses for unknown vs known users.
- [ ] Idempotency considered for POSTs that could be retried (use `Idempotency-Key` header for payments, ticket creation, etc.).
- [ ] Request ID propagated through logs (already handled by `pino-http`).

## 4. Tests — BOTH required, non-negotiable

### Unit tests (`<name>.service.spec.ts`)
- Mock Prisma with `jest.fn()` or a test module.
- Cover: happy path, every validation failure, every authZ failure, boundary cases (empty list, deleted user, null values that shouldn't be null).
- Write the assertion BEFORE the implementation when fixing a bug, to prove the test was red.
- Target ≥80% line coverage on services.

### E2E tests (`test/<name>.e2e-spec.ts`)
- Run against real Postgres + Redis (docker compose up). No mocks here — the point is to catch wiring bugs that mocks hide.
- At minimum: one happy path per role + one failure case per role.
- Isolate state: truncate relevant tables in `afterEach`, or wrap each test in a transaction that rolls back.
- If an e2e test is flaky, fix the cause — do NOT retry or skip.

## 5. Verify before reporting done

Run ALL four — if any fail, keep working:

```bash
pnpm --filter sll-ticketing-api lint
pnpm --filter sll-ticketing-api typecheck
pnpm --filter sll-ticketing-api test
pnpm --filter sll-ticketing-api test:e2e
```

Then manually hit the endpoint via Swagger (http://localhost:3000/api/docs) or `curl`. Type-checking and tests verify the code; the manual hit verifies wiring — env vars, module registration, middleware order.

## 6. Document

- Add the endpoint to the catalog in [docs/API_DESIGN.md](docs/API_DESIGN.md): method, path, auth, request shape, response shape, error codes.
- If it introduces a new error code, add it to the error-code list.
- If security-sensitive (auth, RBAC, data exposure), note the threat model in [docs/SECURITY.md](docs/SECURITY.md).

## 7. Commit discipline

- Conventional commits: `feat(auth): ...`, `fix(tickets): ...`, `test(auth): ...`, `chore: ...`.
- One logical change per commit. Schema + migration + code + tests = one commit.
- Never commit with failing tests or a red CI.

---

## Worked example: "create a login API"

If the user says *only* "create a login API" with no further spec, do NOT start coding. Respond with this plan:

```
Module:    modules/auth/ (exists)
Endpoint:  POST /api/v1/auth/login
Request:   LoginDto { email: string @IsEmail, password: string @MinLength(8) }
Response:  { accessToken: string, refreshToken: string,
             user: { id, email, roles[] } }
Auth:      public (no guard); rate-limited
Side fx:   - update users.lastLoginAt
           - audit-log success + failure (user id, IP, UA)
           - emit AUTH_LOGIN_SUCCESS / AUTH_LOGIN_FAILURE event
Threats:   brute force, credential stuffing, user enumeration, timing attacks
Tests:     Unit (AuthService.login):
             1. happy path -> tokens issued
             2. unknown email -> UnauthorizedException "invalid credentials"
             3. wrong password -> UnauthorizedException "invalid credentials"
             4. disabled user -> UnauthorizedException "invalid credentials"
             5. locked-out user (N failed attempts) -> TooManyRequests
             6. argon2.verify called with user.passwordHash (timing safety)
           E2E:
             1. valid creds -> 200 + valid JWT
             2. wrong password -> 401, no token, response shape identical to (3)
             3. unknown email -> 401, response shape identical to (2)
Migration: none (users table + passwordHash exists)
```

After approval, implement strictly in this order:

1. `dto/login.dto.ts` — LoginDto with validators + Swagger
2. `auth.service.ts` — add `login()`: find user → argon2.verify → issue JWTs → update lastLoginAt → emit event
3. `auth.controller.ts` — POST /login with `@Throttle(5, 60)` and `@Public()`
4. `auth.service.spec.ts` — 6 unit tests
5. `test/auth.e2e-spec.ts` — 3 e2e tests
6. Update `docs/API_DESIGN.md`
7. Run the verify command block. Only then say "done".

### Login-specific security requirements (from SECURITY.md)
- Passwords hashed with `argon2` (already in deps). Never MD5/SHA/bcrypt for new code.
- Generic error message "invalid credentials" — never "user not found" vs "wrong password".
- Constant-ish response time: always call `argon2.verify` even on unknown email (compare against a dummy hash). Prevents timing-based enumeration.
- Rate-limit by IP **and** by email (two separate throttlers).
- Account lockout: after N failed attempts, lock for M minutes. Record in `users.failedLoginAttempts` + `lockedUntil`, not Redis alone (Redis is ephemeral).
- Access token: short TTL (15 min). Refresh token: longer, rotated, one-time-use.
- Audit log every failure including IP and user-agent.
