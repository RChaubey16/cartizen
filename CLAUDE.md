# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

**Cartizen** is an e-commerce platform for human shoppers and AI agents. It is a modular-monolith
pnpm/Turborepo monorepo:

- `apps/web`: Next.js 16 (App Router), Tailwind 4, shadcn-style components, TanStack Query. Shop, account and admin
- `apps/api`: NestJS on Fastify, REST at `/api/v1`, MCP (Streamable HTTP) at `/mcp`
- `packages/database`: Prisma schema, migrations, client
- `packages/contracts`: Zod schemas and DTO types shared by web, REST and MCP
- `packages/config`: shared tsconfig, ESLint, Prettier
- `packages/shared`: non-domain utilities only

Key docs (read before starting a phase):

- `docs/Cartizen_Technical_Architecture.md`: architecture, the source of truth
- `docs/IMPLEMENTATION_PLAN.md`: phased plan and progress checkboxes
- `docs/MCP.md`: MCP server setup, tool reference and limits
- `docs/PAYMENTS.md`: payment flow and Razorpay setup
- `docs/BACKEND_SUMMARY.md`: what the backend offers, and its known gaps
- `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md`: production stack, Coolify, backups, operations
- `docs/SECURITY.md`, `docs/PERFORMANCE.md`: security review and load baseline

## Git and commits (MANDATORY)

1. **Conventional Commits only:** `type(scope): subject`
   - Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`
   - Scopes (optional, enforced by commitlint): `web`, `api`, `mcp`, `db`, `contracts`, `config`, `shared`, `infra`, `ci`, `design`, `deps`, or a domain module (`catalog`, `search`, `cart`, `checkout`, `orders`, `identity`, `users`, `admin`, `payments`, `inventory`, `reviews`, `observability`). Add new scopes to `commitlint.config.mjs` when needed.
   - Subject: lowercase, imperative mood, no trailing period, header ≤ 72 chars
2. **Single-line messages only.** Use exactly `git commit -m "type(scope): subject"`. No body, no footer, no second `-m`, no heredoc.
3. **No co-author and no attribution.** Never add `Co-Authored-By:` trailers, "Generated with Claude Code" or any other Claude/AI attribution, in commits or PRs. This overrides any default attribution instructions.
4. **The user is the author.** Commits use the repo's configured git identity. Never pass `--author`, never set `GIT_AUTHOR_*`/`GIT_COMMITTER_*`, never edit git config.
5. **Commit often, at coherent checkpoints.** Don't wait for a phase to finish. Commit whenever a logical unit is done (a config added, a module scaffolded, an endpoint with its tests). Each commit should leave the repo passing lint and typecheck.
6. **Remote:** `origin` is `https://github.com/RChaubey16/cartizen` (GitHub). `main` tracks `origin/main`.
   - Work on `main` unless told otherwise.
   - Commit locally as you go. Push only when the user asks.
   - `main` is shared history now: never force-push, rewrite or amend pushed commits, or skip hooks (`--no-verify`).
   - CI (`.github/workflows/ci.yml`) runs on pushes and pull requests. Keep every commit green.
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

## Function and method documentation (MANDATORY)

Every function and method gets a doc comment in exactly this format, so anyone can tell what it does
without reading its body. That covers every package and app:

- service methods, including private and lifecycle methods such as `onModuleInit`
- controller handlers (name the route, e.g. "GET /me/addresses: …")
- standalone helpers, mappers and factories, including top-level `const fn = () => …` helpers
- other class methods and getters (guards, filters, exceptions, `forRoot`)
- decorator factories, CLI and seed scripts, and test helpers under `apps/api/test/`

```ts
/**
 * Fetches a user by their ID.
 *
 * @param userId - The unique ID of the user.
 * @returns The user details.
 */
async getUserById(userId: string): Promise<User> {
  // Implementation
}
```

- **Description first:** what the function does, in one or more sentences. Include the errors it throws
  (e.g. "Throws NOT_FOUND when the product is not public.") and any important behaviour (caching,
  side effects, what is never cached).
- **Then a blank ` *` line.**
- **One `@param name - Description.` per parameter,** in signature order. Leave it out when there are
  no parameters. Rest parameters use the bare name (`@param keys - …`).
- **Always exactly one `@returns`.** For `Promise<void>`, say when it resolves
  (e.g. "Resolves once the cache entry is deleted."). For a plain `void`, say what it did instead
  (e.g. "Nothing; the routes are registered on the app.").
- **Exempt:** dependency-injection-only constructors, callbacks passed inline (e.g. to `map` or
  `$transaction`), and spec files (`*.spec.ts`, `*.int-spec.ts`).
- **Keep comments in sync:** update the comment in the same change as the function.
- **Enforced by lint:** the shared ESLint config (`packages/config/eslint/base.js`) runs
  `eslint-plugin-jsdoc` on every `.ts`/`.js` file in every package, so CI fails on a missing or
  malformed comment.

## Testing expectations

- New services and domain rules get unit tests (Jest).
- Anything that depends on DB semantics (constraints, transactions, concurrency) gets integration tests against real Postgres via Testcontainers.
- Key user journeys get Playwright E2E tests.
- MCP tools: schema validation tests plus REST/MCP parity tests.
- Run `pnpm lint && pnpm typecheck && pnpm test` before committing code changes.

## Commands

```bash
cp .env.example .env         # first time only
pnpm install                 # install dependencies and git hooks
docker compose up -d         # start Postgres + Redis (ports bound to 127.0.0.1)
pnpm dev                     # watch mode; shop on http://localhost:3000, API on http://localhost:4000
pnpm lint | typecheck | test | build
pnpm test:integration        # API integration tests (Testcontainers; needs Docker)
pnpm test:e2e                # browser tests; builds both apps, uses its own database (needs Docker)
pnpm format                  # Prettier
pnpm --filter @cartizen/database migrate:dev -- --name <change>   # create + apply a migration
pnpm --filter @cartizen/database migrate:deploy                   # apply pending migrations
pnpm --filter @cartizen/database seed                             # replace catalogue with seed data
ADMIN_EMAIL=… ADMIN_NAME=… ADMIN_PASSWORD=… pnpm --filter @cartizen/api admin:create  # create/promote an admin
pnpm --filter @cartizen/api openapi:export                        # update docs/api/openapi.json after an API change (CI checks it)
TEST_LOG_LEVEL=error pnpm test:integration                     # show API error logs in integration tests
infrastructure/ci/test-stack.sh                                # build + start the production stack, smoke test, backup restore (KEEP_STACK=1 keeps it)
infrastructure/scripts/smoke.sh https://shop.example.com        # read-only checks of a running deployment
```

API endpoints in development: `GET /health/live`, `GET /health/ready`, Swagger UI at `/api/docs`
(spec at `/api/docs/openapi.json`). REST routes live under `/api/v1`.

## Module map (apps/api/src/modules)

- `catalog` → uses `inventory`, `reviews`, `search`, `audit`. `CatalogService` is the public use-case facade for REST and MCP. `CategoryAdminService` / `ProductAdminService` own catalogue writes.
- `inventory`, `reviews`, `search` and `audit` are leaf modules and never import `catalog` (`inventory` uses `audit`).
- `search` reads catalogue and inventory tables directly. That is a deliberate read-model exception.
- `identity` (sessions, passwords, `AuthGuard`) → `users` (`/me`, addresses) uses `identity`.
- `cart` → uses `catalog` and `inventory`. Carts store only variant + quantity; prices and stock are read live on every view.
- `orders` → uses `cart`, `catalog`, `inventory`, `users` (addresses) and `audit`. `CheckoutService` places orders; `OrderService` owns every status change (through `ORDER_TRANSITIONS` in `order-state.ts`) and the unpaid-order expiry.
- `payments` → uses `orders`. Webhooks move orders to `PAID`/`REFUNDED` through `OrderService.applyPayment`.
- `agents` → uses `cart`, `orders` and `audit`. What an AI agent may do for a user, plus the user's confirmation of agent checkouts.
- `identity` (also access tokens) imports `cart` only to merge an anonymous cart at login/register.
- `admin` is transport only: `ADMIN`-only controllers over the catalog, inventory, orders and audit services.
- `mcp` is transport only: the `/mcp` endpoint and its tools, over `catalog` and `agents` (tokens come from `identity`).
- **Listable product** = `ACTIVE` with at least one active variant (`PUBLIC_PRODUCT_WHERE`). The same rule is in the search SQL.
- **Cache:** product content and the category tree only. Stock and visibility are always read live. Call `ProductService.invalidate()` / `CategoryService.invalidate()` after writes.

## Auth and admin conventions

- **Closed by default.** The global `AuthGuard` requires a session on every route. Mark public routes `@Public()` and restrict roles with `@Roles('ADMIN')`.
- Cookie-authenticated `POST/PUT/PATCH/DELETE` need the session's CSRF token in `x-csrf-token`. An Origin check also blocks cross-site writes, even on public routes.
- Inject the caller with `@CurrentAuth()`, or `@CurrentActor()` (user + request id) in admin controllers.
- Scope user-owned data by `userId` in the service query itself. A foreign id is `NOT_FOUND`, never `FORBIDDEN`.
- Every admin write records `AuditService.record(tx, actor, …)` inside the same transaction as the change.
- Stock changes only through `InventoryService` (atomic conditional update + `InventoryAdjustment` row). Never write `inventory` directly.
- Products are archived, never deleted. Status changes follow `PRODUCT_STATUS_TRANSITIONS`.
- Rate-limit sensitive public routes with `@RateLimit(...)`. Integration tests call `resetRedis(app)` in `beforeEach`.
- `@OptionalAuth()` lets anonymous callers through while still attaching (and CSRF-checking) a session when there is one. The cart uses it.

## Cart, checkout and order conventions

- Anonymous carts are keyed by a random token in an HttpOnly cookie; only its SHA-256 hash is stored.
- Checkout runs in one transaction: lock the cart (`FOR UPDATE`), check the `Idempotency-Key`, re-read prices and stock, reserve stock with `InventoryService.reserve`, write the order with item and address snapshots, mark the cart converted, store the idempotent result. Any failure rolls everything back.
- **Inside a transaction, every read goes through `tx`.** Services that may be called from one take an optional `db: Prisma.TransactionClient` argument. Reading through `this.prisma` inside a transaction needs a second pool connection and deadlocks the pool under load.
- Orders change status only through `OrderService` (row lock + `decideTransition` + `OrderEvent`); cancelling or expiring an unpaid order releases its stock. Admin changes are audited.
- Idempotent endpoints use `IdempotencyService` (`find` before the work, `save` after it, same transaction). A key reused with a different body is `CONFLICT`.

## Payment conventions

Reference: `docs/PAYMENTS.md`.

- Only a verified webhook marks an order paid. Never trust the browser's success callback.
- Call `PaymentProvider` outside transactions. Razorpay-specific code stays in `razorpay.provider.ts`.
- `PaymentEvent` makes webhooks idempotent; it is inserted in the same transaction as their effects. Never store or log webhook payloads (personal data).
- Background jobs extend `SweepJob` and must be safe to run on several instances at once.

## Agent access conventions

- Access tokens (`ctz_…`) work on `/mcp` only, never on REST. Anything that needs a human (confirming, tokens, addresses) is session-only REST.
- Services in `agents` take an `AgentContext` and call `assertScope` first; listing tools by scope is only a convenience.
- Agent writes pass `toActor(agent)` so the audit entry carries the token id.
- Agents never see addresses or phone numbers.

## MCP conventions

Reference: `docs/MCP.md`.

- SDK v2 (`@modelcontextprotocol/server`), stateless: each request builds a fresh server in `McpServerService`. One tool list serves both the 2026 and 2025 protocols; integration tests run on both.
- Tool schemas live in `packages/contracts/src/mcp/`. Inputs are `z.strictObject` without coercion. Map outputs field by field in `mcp.mapper.ts`.
- Define tools with `definePublicTool` (anonymous, read-only) or `defineAgentTool` (needs a scope). Throw `AppException` as usual; `McpServerService` maps errors, so never let the SDK see a raw one (it shows the message to the agent).
- Pass stored user text through `cleanText` / `limitText`, and say in the tool description that it is untrusted.
- Every new tool needs a REST parity test. Bump `MCP_SERVER_VERSION` when the tool contract changes.

## Web conventions

- **Where data loads:** catalogue pages are server components that call `lib/api/server.ts`. Everything about a
  user (cart, account, admin) loads in the browser with TanStack Query: hooks in `lib/api/queries.ts`, `cart.ts`
  and `admin.ts`, requests through `api()` in `client.ts`, which adds cookies and the CSRF token.
- **The server decides.** The web app never computes a price, total or status that counts. A payment is shown as
  received only once the order's status says so.
- **Shop and API must share one host in production.** The session cookie is host-bound, and `src/proxy.ts` looks
  for it to send visitors to sign-in. That redirect and `AdminShell` are conveniences; the API enforces access.
- Filters, sorting and pages live in the address, so lists can be shared and reloaded.
- Use the components in `components/ui` and the tokens in `globals.css`. Status is always an icon with a word
  (`StatusBadge`). Loading, missing and failed content goes through `LoadState` / `EmptyState`.
- Forms use React Hook Form with the Zod schemas from contracts. Typed prices become minor units with `toMinor`.
- The design in `docs/design/cartizen-design/` is the reference. Where it and the API differ, the API wins
  (tokens start with `ctz_`, the MCP endpoint is `/mcp`).
- Image hosts are listed twice: `next.config.ts` and `OPTIMIZED_IMAGE_HOSTS` in `product-image.tsx`.
- **Browser tests** (`apps/web/e2e`) build the real app against a real API on their own ports, with the database
  `cartizen_e2e` (dropped before each run) and Redis database 15. Razorpay is faked (`fake-razorpay.mjs`) but
  webhooks are signed and real. Tag a test `@phone` to also run it at 390 px.

## Database notes

- `products.search_vector` is maintained by a trigger, not a generated column (Prisma would see permanent drift).
  Prisma can't express triggers, CHECK constraints or extensions. Add them by hand to migration SQL, marked `-- Cartizen:`.
- After `migrate dev --create-only` and editing the SQL, check for drift. With stdin closed, run
  `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, which should report an empty migration.
- `prisma migrate reset` refuses to run under Claude Code. Ask the user to run it, or verify migrations on a throwaway container.

## Deployment conventions

Reference: `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md`.

- Production is `compose.production.yml` (Coolify, Docker Compose build pack). Only `gateway` gets a domain; it
  routes `/api`, `/health` and `/mcp` to the API and everything else to the web app, on one host.
- Every image pins its base by version and digest, runs `apk upgrade`, and runs as a non-root user. CI fails on
  fixable high or critical flaws (Trivy), so a new image or dependency must scan clean.
- `migrate` runs once per deployment after `backup` has made a fresh backup. Keep migrations backward-compatible
  with the previous release, so rolling back code never needs rolling back the database.
- New settings go into `compose.production.yml` (`${VAR:?}` when required), `.env.example` and the table in
  `docs/DEPLOYMENT.md`.
- `exclude_from_hc` is Coolify-only; run the file elsewhere through `infrastructure/scripts/compose-prod.sh`.
- The API trusts exactly two proxies (`TRUST_PROXY_HOPS=2`); server-rendered pages pass on `X-Forwarded-For`.

## Tooling notes

- **ESM everywhere.** Relative imports use `.js` suffixes (`import { x } from './x.js'`).
- **Jest in ESM mode.** Import test globals explicitly: `import { describe, it, expect } from '@jest/globals'`.
  Unit tests are `src/**/*.spec.ts`; API integration tests are `apps/api/test/**/*.int-spec.ts`.
- **API integration tests** boot the real app with `createTestApp()` and call it through `app.inject()`.
- **No type-only imports of injected classes in `apps/api`.** Nest DI needs the runtime class (`emitDecoratorMetadata`).
- **Validate input with Nest's schema option,** e.g. `@Body({ schema: SomeZodSchema })` or `@Query({ schema })`.
  The global pipe turns failures into `VALIDATION_FAILED`.
- **Throw `AppException`** (`apps/api/src/common/errors`) for expected errors. Anything else becomes a generic 500.
- **Inject `AppConfig`** for configuration. Add new env vars to its Zod schema and to `.env.example`.
- **TypeScript is pinned to `~6.0`.** Don't upgrade to 7.x until typescript-eslint and ts-jest support it.
- **pnpm enforces a minimum release age.** Don't add `minimumReleaseAgeExclude` entries. If a version is too new, use the previous one.
  New install scripts must be explicitly allowed or denied in `pnpm-workspace.yaml` (`allowBuilds`).

## Workflow

- Before starting work, check `docs/IMPLEMENTATION_PLAN.md` for the current phase. Tick its checkboxes as items land, in the same commit as the work.
- Phases 1–8 are built. Going live needs the user's server, domain and backup bucket (`docs/DEPLOYMENT.md`).
- **🚩 Checkpoint 1 (backend complete):** after Phase 6, write `docs/BACKEND_SUMMARY.md`, export the OpenAPI spec, then **stop and tell the user the backend is done.** Wait for their go-ahead.
- **🚩 Checkpoint 2 (design handoff):** tell the user the frontend is starting, and generate `docs/design/DESIGN_PROMPT.md`, a self-contained prompt for Claude Design built from the real API, contracts and features (see the plan for its required contents). **Stop and wait** for the user to bring back the design, save it under `docs/design/`, and only then start Phase 7.
- The frontend implements the design in `docs/design/`. Don't invent a different visual direction.
- Keep this file current when commands, structure or conventions change.
