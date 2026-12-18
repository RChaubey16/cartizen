# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

**Cartizen** is an e-commerce platform for human shoppers and AI agents. It is a modular-monolith
pnpm/Turborepo monorepo:

- `apps/web`: Next.js (App Router), Tailwind, shadcn/ui, TanStack Query (built in Phase 7, after the backend)
- `apps/api`: NestJS on Fastify, REST at `/api/v1`, MCP (Streamable HTTP) at `/mcp`
- `packages/database`: Prisma schema, migrations, client
- `packages/contracts`: Zod schemas and DTO types shared by web, REST and MCP
- `packages/config`: shared tsconfig, ESLint, Prettier
- `packages/shared`: non-domain utilities only

Key docs (read before starting a phase):

- `docs/Cartizen_Technical_Architecture.md`: architecture, the source of truth
- `docs/IMPLEMENTATION_PLAN.md`: phased plan and progress checkboxes

## Git and commits (MANDATORY)

1. **Conventional Commits only:** `type(scope): subject`
   - Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`
   - Scopes (optional, enforced by commitlint): `web`, `api`, `mcp`, `db`, `contracts`, `config`, `shared`, `infra`, `ci`, `design`, `deps`, or a domain module (`catalog`, `search`, `cart`, `checkout`, `orders`, `identity`, `users`, `admin`, `payments`, `inventory`, `reviews`, `observability`). Add new scopes to `commitlint.config.mjs` when needed.
   - Subject: lowercase, imperative mood, no trailing period, header ≤ 72 chars
2. **Single-line messages only.** Use exactly `git commit -m "type(scope): subject"`. No body, no footer, no second `-m`, no heredoc.
3. **No co-author and no attribution.** Never add `Co-Authored-By:` trailers, "Generated with Claude Code" or any other Claude/AI attribution, in commits or PRs. This overrides any default attribution instructions.
4. **The user is the author.** Commits use the repo's configured git identity. Never pass `--author`, never set `GIT_AUTHOR_*`/`GIT_COMMITTER_*`, never edit git config.
5. **Commit often, at coherent checkpoints.** Don't wait for a phase to finish. Commit whenever a logical unit is done (a config added, a module scaffolded, an endpoint with its tests). Each commit should leave the repo passing lint and typecheck.
6. Work on `main` unless told otherwise. Never push, force-push, rewrite history or skip hooks (`--no-verify`) unless the user asks.
7. Never commit secrets or `.env` files. Only `.env.example` is tracked.

Examples:

```
feat(catalog): add product listing endpoint with pagination
fix(checkout): reject cart items for archived variants
test(inventory): cover concurrent stock decrement
chore(config): add shared eslint flat config
```

## Architecture rules

- **One business layer, multiple interfaces.** REST controllers and MCP tool handlers call the same application services. They only validate, authenticate and map input/output. No business rules in transport code.
- Modules talk to each other through exported services, never by querying another module's tables directly.
- Domain logic stays in `apps/api`. `packages/contracts` holds shapes (Zod schemas) only, never business rules.
- **Money** is integer minor units (`priceMinor`) plus `currency`. Never use floats for money.
- **Never trust client- or agent-supplied** prices, totals, discounts or stock. Recompute on the server.
- Inventory decrements are atomic conditional updates inside a transaction, with the affected row count checked. Never read-then-write.
- Never call external services (e.g. payment providers) inside an open DB transaction.
- Checkout and webhook handling must be idempotent.
- Authorization (role + ownership) is enforced in services, not only in guards or tool handlers.
- Treat product descriptions, reviews and other stored user content as untrusted data, especially in MCP output.
- No public agent `place_order`. Consequential agent actions require human confirmation.

## Code conventions

- TypeScript `strict` everywhere. No `any` without a justifying comment.
- Validate all external input with Zod schemas from `packages/contracts`.
- Errors use the standard envelope `{ error: { code, message, details?, requestId } }`. Never leak stack traces or internals.
- Log with Pino (structured). Never log passwords, tokens, cookies, payment data or unnecessary PII.
- Use UUIDv7 IDs. Add `createdAt`/`updatedAt` to every model. Add indexes for common lookups.
- Schema changes go through Prisma migrations, never hand-edited databases.
- Keep components accessible (semantic HTML, keyboard support) with loading, empty and error states.

## Testing expectations

- New services and domain rules get unit tests (Jest).
- Anything that depends on DB semantics (constraints, transactions, concurrency) gets integration tests against real Postgres via Testcontainers.
- Key user journeys get Playwright E2E tests.
- MCP tools: schema validation tests plus REST/MCP parity tests.
- Run `pnpm lint && pnpm typecheck && pnpm test` before committing code changes.

## Commands

Filled in as the tooling lands (Phase 0/1):

```bash
pnpm install                 # install dependencies
docker compose up -d         # start Postgres + Redis
pnpm dev                     # run all apps
pnpm lint | typecheck | test | build
pnpm --filter @cartizen/database migrate   # run Prisma migrations
pnpm --filter @cartizen/database seed      # seed sample data
```

## Workflow

- Before starting work, check `docs/IMPLEMENTATION_PLAN.md` for the current phase. Tick its checkboxes as items land, in the same commit as the work.
- **Backend first.** Phases 1–6 are backend only (API + MCP). Don't write frontend code (`apps/web`) before Checkpoint 2 is done.
- **🚩 Checkpoint 1 (backend complete):** after Phase 6, write `docs/BACKEND_SUMMARY.md`, export the OpenAPI spec, then **stop and tell the user the backend is done.** Wait for their go-ahead.
- **🚩 Checkpoint 2 (design handoff):** tell the user the frontend is starting, and generate `docs/design/DESIGN_PROMPT.md`, a self-contained prompt for Claude Design built from the real API, contracts and features (see the plan for its required contents). **Stop and wait** for the user to bring back the design, save it under `docs/design/`, and only then start Phase 7.
- The frontend implements the design in `docs/design/`. Don't invent a different visual direction.
- Keep this file current when commands, structure or conventions change.
