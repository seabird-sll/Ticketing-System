# Architecture

> How the Sll_ticketing backend is structured and why.

## Guiding principles

1. **Modular monolith first** — one deployable unit, organized into strict domain modules. Extract to microservices only when a specific module shows a measurable scaling bottleneck.
2. **Controllers are thin** — they do HTTP concerns only (routing, validation, serialization). All business logic lives in services.
3. **Modules are isolated** — one module only depends on another through that module's exported services. No reaching into another module's internals, no cross-module database joins from outside the owning service.
4. **Repository pattern for persistence** — services call Prisma only through a repository layer (or Prisma service directly in simple cases) so the ORM can be swapped later without touching business logic.
5. **Fail at the boundary** — validate all input at the controller boundary. Trust internal service contracts.
6. **Explicit over magical** — prefer plain TypeScript and small focused classes over heavy frameworks or metaprogramming.

## Layers

```
┌──────────────────────────────────────────────────────────┐
│  Transport (HTTP / Fastify)                              │
│  ─ Controllers   ─ DTOs   ─ Guards   ─ Interceptors      │
└──────────────────────────────────────────────────────────┘
                         │
┌──────────────────────────────────────────────────────────┐
│  Domain                                                  │
│  ─ Services  ─ Domain events  ─ Policies/RBAC checks     │
└──────────────────────────────────────────────────────────┘
                         │
┌──────────────────────────────────────────────────────────┐
│  Persistence                                             │
│  ─ Prisma models  ─ Repositories  ─ Migrations           │
└──────────────────────────────────────────────────────────┘
                         │
┌──────────────────────────────────────────────────────────┐
│  Infrastructure                                          │
│  PostgreSQL  Redis (+ BullMQ)  MinIO  Firebase Admin     │
└──────────────────────────────────────────────────────────┘
```

## Module map

| Module | Responsibility |
|---|---|
| `auth` | Login, JWT access/refresh tokens, logout, OTP reset |
| `users` | User profile, device tokens, role lookup |
| `tickets` | Ticket CRUD, status transitions, status history, RBAC scoping |
| `attachments` | Pre-signed upload/download URLs (MinIO), post-upload processing queue |
| `notifications` | Outbound FCM (via queue), persisted notification history |
| `masters` | Read-only masters: companies, locations, departments |
| `dashboard` | Aggregated ticket stats, cached |
| `feedback` | Ticket ratings and remarks |
| `common` | Global filters, interceptors, decorators, guards |
| `shared` | Cross-cutting infra: Prisma, logger, queue wrappers |

## Request lifecycle

1. Fastify receives the HTTP request.
2. Global `helmet` sets security headers; CORS is checked.
3. `ThrottlerGuard` enforces rate limits.
4. `JwtAuthGuard` validates the bearer token unless the route is `@Public()`.
5. `RolesGuard` checks required roles from `@Roles(...)`.
6. `ValidationPipe` validates and transforms the DTO.
7. Controller delegates to a service.
8. Service performs business logic, calls Prisma, may emit domain events.
9. `TransformInterceptor` wraps the result in `{ success: true, data, meta? }`.
10. `AllExceptionsFilter` catches any error, normalizes to `{ success: false, error: { ... } }`.
11. `x-request-id` is attached to every response for traceability.

## Domain events

Services emit events via `EventEmitter2`. Other modules subscribe via `@OnEvent`. This keeps modules loosely coupled: adding a new listener does not require changes to the emitter.

Defined events:
- `ticket.created`
- `ticket.status_changed`
- `ticket.reopened`
- `ticket.resolved`

Rule: events are fire-and-forget and should never contain logic that must succeed inside the triggering transaction. Anything that must run reliably goes through a BullMQ job.

## Asynchronous work

Two categories of background work:

- **Reactive (short)** — triggered by an event, executes quickly (send push, enqueue email). BullMQ queue `notifications`.
- **Heavy (long)** — image compression, thumbnail generation, batch report export. BullMQ queue `attachments` (or dedicated queues as needed).

Every queued job has `attempts` and `backoff` configured. Failed jobs land in a dead-letter state after exhaustion and are surfaced via metrics.

## Data ownership

Each module owns its tables. Cross-module reads go through the owning module's service. Example: the `dashboard` module counts tickets via the `Ticket` table because counting is trivially an aggregate, but any ticket-specific business rule (scope, access) must come from `tickets`.

## Why NestJS + Fastify + Prisma

- **NestJS** — strong module system, DI, decorators, first-class testing.
- **Fastify** — faster than Express with the same NestJS API surface.
- **Prisma** — type-safe queries, clear migrations, painless schema evolution.

## When to split to microservices

Split only when you can answer "why" in one sentence:

- **Notifications workers** overwhelm the API node → extract the worker to its own deployable.
- **File processing** needs different scaling (GPU, more memory) → extract.
- **Reporting** becomes heavy and OLAP-style → move to a separate read replica and service.

Until then: one repo, one deployable.
