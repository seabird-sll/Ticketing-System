# Contributing

> Conventions for code, commits, and reviews on this repository.

## Ground rules

- Keep PRs small. Reviewer attention is the scarcest resource.
- Ship working software. A half-finished feature behind a flag is better than a big-bang merge.
- Follow the conventions documented in `docs/`. If a convention is wrong, change the doc first, then the code.
- Ask before making architectural changes. Don't sneak a new framework in via a "small" PR.

## Branching

- `main` is always deployable.
- Feature branches: `feat/<short-slug>`, `fix/<short-slug>`, `chore/<short-slug>`.
- No long-lived branches. If a branch is > 2 weeks old, merge or discard.

## Commits

Conventional Commits:

```
feat(tickets): support reopen with justification
fix(auth): rotate refresh token on every use
chore(deps): bump prisma to 5.18
docs(api): clarify pagination contract
```

Scope (in parens) is the module name or a short label. First line ≤ 72 chars. Body explains **why** (the what is in the diff).

## Pull requests

Required in PR description:
1. **What changes** — 1–3 bullets.
2. **Why** — the motivation.
3. **How to verify** — manual or automated steps.
4. **Risks / rollback** — for non-trivial changes.
5. Link to issue / ticket.

CI must pass: lint, typecheck, tests, build.

## Code review

Reviewers ask:
- Does this fit the architecture? (Read [ARCHITECTURE.md](ARCHITECTURE.md) if unsure.)
- Is the boundary of the change clear? (No drive-by refactors mixed in.)
- Are there tests for the new behavior?
- Are errors handled meaningfully, or just caught and swallowed?
- Is there a simpler way?

Authors respond to every review comment explicitly — "done", "why not", or a follow-up task. No silent dismissals.

## Style

- TypeScript strict mode. `any` is an error.
- Prefer small pure functions. Keep classes focused.
- No magic numbers / strings — use config or named constants.
- Error messages are user-facing; write them like the user will read them.

## Naming

- Classes: `PascalCase`.
- Functions / variables: `camelCase`.
- Constants: `UPPER_SNAKE_CASE`.
- File names: `kebab-case.ts` for multi-word files.
- DTOs end in `Dto`; services in `Service`; modules in `Module`.

## Comments

Default: **don't write them**.
Exceptions worth a comment:
- A subtle invariant that isn't obvious from code.
- A workaround for a bug in a dependency (link the bug).
- A non-obvious tradeoff the code had to make.

Don't write:
- "This method returns X." (the type does)
- "Used by the login flow." (grep does)
- TODO comments without an issue link and an owner.

## Dependencies

- Adding a dep requires justifying it in the PR. "Why not stdlib / existing?" must be answered.
- Dev deps are cheap; runtime deps are expensive (attack surface, upgrade cost).
- Avoid micro-packages (`is-even`, `left-pad`). Inline a helper instead.
- Prefer widely-maintained libraries (> 1M weekly downloads, active commits).

## Releases

- Tag releases with `v<MAJOR>.<MINOR>.<PATCH>`.
- CHANGELOG.md lists every user-visible change per release.
- Breaking API changes require a new URI version (`v2`). See [API_DESIGN.md](API_DESIGN.md).

## Security disclosure

- Do **not** open a public issue for a security vulnerability.
- Email the maintainers directly. See SECURITY.md in the repo root.

## Definition of done

A change is "done" when:
- Code merged to `main` via PR.
- CI green.
- Migration applied in staging; seed updated if needed.
- Docs updated if the behavior is user-visible.
- Observability updated: new metrics / logs / alerts if new hotpath.
