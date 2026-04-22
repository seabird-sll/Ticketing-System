# Testing

> What we test, how we test it, and what we deliberately don't.

## Pyramid

```
        ┌─────────────┐
        │   e2e (few) │
        ├─────────────┤
        │ integration │
        ├─────────────┤
        │   unit      │  (the most)
        └─────────────┘
```

- **Unit** — services, pure utilities, guards. Mock external deps.
- **Integration** — services against a real Postgres (containerized).
- **e2e** — full HTTP pipeline with real DB, Redis, MinIO.

## Unit tests

- Colocated next to source: `*.service.spec.ts`, `*.guard.spec.ts`.
- Mock Prisma with `jest-mock-extended` or hand-rolled stubs.
- Test business rules, not framework glue.
- Aim for ≥ 80% service coverage. Don't chase 100% — branches on `if (config) { ... }` boot paths aren't worth it.

Example target cases for `TicketsService`:
- Customer cannot list other users' tickets.
- Admin can list all tickets.
- Creating a ticket with an `Idempotency-Key` twice returns the same ticket.
- Status transition inserts a history row.
- Reopen emits a status-changed event.

## Integration tests

- Run against a **real** Postgres from docker-compose.
- Each test resets the DB (truncate + reseed) or uses transactional rollback.
- Cover Prisma queries and any SQL-level invariants (uniqueness, FK cascade).

## E2E tests

- `test/` directory, config `test/jest-e2e.json`.
- Boot the Nest app, make real HTTP calls via Supertest.
- Use the full middleware stack: validation, auth, filters.
- Golden path per major feature:
  - Login → raise ticket → attach file → admin updates status → feedback.
  - Forgot password → verify OTP → reset → login.
- Limit to a handful. E2E is expensive; unit tests are where you test edge cases.

## Contract tests with clients

The Flutter and Next.js clients consume this API. To prevent contract drift:
- CI exports the OpenAPI JSON (`swagger-ui` spec).
- Clients generate TS/Dart types from it.
- A breaking schema change is caught at client build time, not runtime.

## What we don't test

- **Framework internals** — we trust NestJS, Prisma, Fastify.
- **Third-party SDKs** — don't mock FCM's internals; mock `FcmService.send`.
- **Trivial getters/setters.**
- **DTO validation decorators** — `class-validator` is already tested. But **do** test that `@Body() dto` rejects bad input at the HTTP level in e2e.

## Test data

- Prefer factories (`fakeUser(overrides)`) over static fixtures.
- No real production data, ever. Synthetic only.

## Running tests in CI

- Spin up Postgres, Redis, MinIO via docker-compose or service containers.
- Run unit tests first (fail fast).
- Then integration + e2e.
- Fail the build on:
  - Any test failure.
  - Coverage below threshold.
  - Linter or typecheck errors.

## Flaky tests

- Zero tolerance. A flaky test is worse than no test — it erodes trust in CI.
- If a test fails intermittently: skip it, open an issue, fix the **root cause** (race condition, shared state, time-dependence). Never retry a flaky test into green.

## Local test speed

- Unit tests should run in < 10 seconds.
- E2E should run in < 2 minutes.
- If they slow down, profile and fix — slow tests don't get run.

## Mutation testing (optional)

Once the suite is stable, run Stryker periodically to verify tests actually catch regressions, not just run the code.
