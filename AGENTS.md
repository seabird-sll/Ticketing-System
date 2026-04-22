# Sll_ticketing monorepo

Two apps, managed with pnpm workspaces. See root [README](README.md) for setup.

- `apps/api/` — NestJS 10 + Fastify + Prisma + BullMQ (port 3000)
- `apps/web/` — Next.js 15 + React 19 + Tailwind (port 3001)

## Working on the backend API

**When the user asks you to create, modify, or fix any backend API endpoint, you MUST follow the workflow in [apps/api/AGENTS.md](apps/api/AGENTS.md).**

That file defines: plan-first response, implementation order (DTO → service → controller → module), security checklist, required unit + e2e tests, and the verify command block that must pass before reporting done.

Do not short-circuit the workflow even if the user's request sounds simple ("just add a login endpoint", "quick auth change"). The workflow exists because the user has explicitly asked for it.

## Working on the web app

Standard Next.js 15 / React 19 conventions. All API calls go through `apps/web/src/lib/api-client.ts` — never call `fetch` directly from components.

## Package manager

This repo uses **pnpm** (pinned to 9.12.0 in `packageManager`). Do not suggest npm or yarn commands.
