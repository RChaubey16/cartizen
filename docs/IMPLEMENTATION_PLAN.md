# Cartizen — Phased Implementation Plan

Source of truth for _what_ and _why_: [`Cartizen_Technical_Architecture.md`](./Cartizen_Technical_Architecture.md).
This document covers _how_ and _in what order_. Tick boxes as work lands; each phase ends with a
working, committed, testable system.

Status legend: `[ ]` todo · `[~]` in progress · `[x]` done

## Build order at a glance

```
Phase 0  Bootstrap
Phase 1  Backend foundation          ┐
Phase 2  Catalogue API               │
Phase 3  Identity & admin API        │  Backend
Phase 4  Cart, checkout & orders API │
Phase 5  MCP (read-only)             │
Phase 6  Payments & agent actions    ┘
🚩 Checkpoint 1  Backend complete         ← stop and report to the user
🚩 Checkpoint 2  Design handoff           ← design prompt for Claude Design; wait for the design
Phase 7  Frontend (built from the design)
Phase 8  Production deployment & hardening
```

**Backend first.** The whole API (REST + MCP) is built and tested before any UI work. The frontend
is designed once, from the finished API, and then implemented against it.

---

## Decisions made for this plan

The architecture doc left a few choices open. These are the picks, changeable before the relevant
phase starts.

| Topic                  | Decision                                                                                                                               | Reason                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Build order            | Backend (Phases 1–6), then the design handoff, then the frontend                                                                       | The design is based on the real, finished API and features                                                    |
| Node / package manager | Node 26 LTS, pnpm 12, pinned via `.nvmrc`, `packageManager` and `engines`                                                              | Matches local toolchain                                                                                       |
| Auth (web)             | Opaque server-side sessions in Postgres, cached in Redis, sent as `Secure; HttpOnly; SameSite=Lax` cookie + CSRF token on mutations    | Real logout/session invalidation without JWT revocation lists                                                 |
| Auth (MCP, Phase 6)    | Scoped personal access tokens (hashed at rest), with OAuth as a later upgrade                                                          | Works with current MCP clients; scopes map to tool permissions                                                |
| MCP hosting            | `McpModule` inside `apps/api`, Streamable HTTP at `/mcp`; optional second entry point (`main.mcp.ts`) for a separate `mcp.` deployment | Guarantees REST/MCP share the same services with no cross-app imports. `apps/mcp` from the doc is not needed. |
| Money                  | Integer minor units (`priceMinor: Int`) + `currency` (default `INR`)                                                                   | Doc §9                                                                                                        |
| IDs                    | UUIDv7 primary keys                                                                                                                    | Non-sequential, index-friendly                                                                                |
| Payments               | Razorpay test mode (INR-native); Stripe kept as an alternative                                                                         | INR is the default currency                                                                                   |
| Tests                  | Jest + Supertest + Testcontainers (API), Jest + Testing Library (web units), Playwright (E2E), k6 (perf)                               | Doc §16                                                                                                       |
| Lint/format            | ESLint (flat config) + Prettier, shared from `packages/config`                                                                         | Doc §5                                                                                                        |
| Commit enforcement     | commitlint + husky `commit-msg` hook (Conventional Commits, single line)                                                               | Rules in `CLAUDE.md`                                                                                          |

---

## Phase 0 — Repository bootstrap ✅

**Goal:** an empty but well-configured monorepo that enforces the project's conventions from the first commit.

- [x] `.editorconfig`, `.nvmrc`, `.npmrc`, full `.gitignore`
- [x] Root `package.json` (`packageManager`, `engines`), `pnpm-workspace.yaml`, `turbo.json`
- [x] `packages/config`: shared `tsconfig` bases (node, nextjs, library), ESLint flat config, Prettier config
- [x] husky + commitlint (`@commitlint/config-conventional`, plus `body-empty`, `footer-empty` and a ban on `Co-Authored-By` trailers)
- [x] lint-staged for staged-file formatting
- [x] Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `format`, `format:check`
- [x] Skeleton `README.md`

**Commit checkpoints (examples):**
`chore: initialize pnpm workspace and turborepo` →
`chore(config): add shared typescript, eslint and prettier configs` →
`build: add husky, commitlint and lint-staged`

**Exit criteria:** `pnpm install && pnpm lint && pnpm typecheck` pass; a non-conventional or multi-line commit message is rejected by the hook.

---

## Phase 1 — Backend foundation ✅

**Goal:** a running API with Postgres, Redis, health checks, logs and CI.

### 1.1 Local infrastructure

- [x] `docker-compose.yml`: `postgres:16` and `redis:7-alpine` with health checks and named volumes; ports bound to `127.0.0.1` only
- [x] `.env.example` (no real secrets); `.env` git-ignored
- [x] `infrastructure/scripts/` helpers (e.g. `db-reset.sh`)

### 1.2 Database package

- [x] `packages/database`: Prisma 7 schema, generated ESM client, `pg` driver adapter, `migrate`/`generate` scripts (seed script moves to Phase 2, with real catalogue data)
- [x] Baseline migration (e.g. `User` table only, to prove the pipeline)

### 1.3 API app (`apps/api`)

- [x] NestJS with `@nestjs/platform-fastify`, global prefix `/api/v1`
- [x] Typed config module: env validated with Zod at boot, fail fast
- [x] `PrismaModule` and `RedisModule` (ioredis) with graceful shutdown hooks
- [x] Pino logging (`nestjs-pino`): request ID / correlation ID, redaction of auth headers, cookies, passwords
- [x] Global exception filter: one stable error shape `{ error: { code, message, details?, requestId } }`, no stack traces in responses
- [x] Zod validation through Nest 12's built-in `StandardSchemaValidationPipe` (`@Body({ schema })`), mapped to `VALIDATION_FAILED`
- [x] `ObservabilityModule`: `GET /health/live`, `GET /health/ready` (DB + Redis checks)
- [x] OpenAPI (Swagger) served at `/api/docs` in non-production
- [x] Helmet, CORS allowlist from config
- [x] Jest (ESM, ts-jest) unit setup; Testcontainers integration harness (Postgres + Redis) using Fastify `inject`, with health, error-envelope, request-ID, CORS and readiness-failure tests

### 1.4 Shared packages

- [x] `packages/contracts`: Zod schemas + inferred types; pagination and error-envelope schemas
- [x] `packages/shared`: non-domain utilities (money formatting, result type, `withTimeout`); UUIDv7 IDs come from Prisma `@default(uuid(7))`

### 1.5 CI

- [x] GitHub Actions: install (cached pnpm), `format:check`, `lint`, `typecheck`, unit tests, integration tests (Testcontainers), `build`
- [x] Turborepo caching in CI

**Exit criteria:** `docker compose up -d && pnpm dev` serves the API; `/health/ready` reports green; Swagger loads; CI is green.

> Verified locally under CI conditions (clean checkout, no `.env`). The GitHub workflow runs for real once the repo has a remote.

---

## Phase 2 — Catalogue API ✅

**Goal:** the full public catalogue is available over REST.

### 2.1 Data model

- [x] `Category` (self-relation `parentId`, unique `slug`, `sortOrder`)
- [x] `Product` (`status: DRAFT | ACTIVE | ARCHIVED`, unique `slug`, `categoryId`, `isFeatured`)
- [x] `ProductVariant` (unique `sku`, `attributes Json`, `priceMinor Int`, `currency`, `isActive`)
- [x] `ProductImage` (`productId`, optional `variantId`, `url`, `altText`, `sortOrder`)
- [x] `Inventory` (one per variant, `availableQuantity Int` with a `CHECK >= 0` constraint); also CHECKs for price ≥ 0, ISO currency, rating 1–5
- [x] `Review` model (read endpoints now; writing reviews comes later)
- [x] Indexes: slug, category, status, sku, inventory variant; `pg_trgm` GIN on name + GIN on a trigger-maintained `search_vector` (a generated column would cause permanent Prisma drift)
- [x] Deterministic seed (`pnpm --filter @cartizen/database seed`): 20 categories, 77 products, ~450 variants, images, mixed stock, reviews in all statuses

### 2.2 Modules and endpoints

- [x] `CatalogModule`: `CatalogService` facade (the use cases REST and MCP share), `CategoryService`, `ProductService`. Listable = `ACTIVE` with ≥ 1 active variant
- [x] `SearchModule`: full-text + typo-tolerant search, category (with descendants), price range, `inStockOnly`, `featured`, sort, pagination (pageSize ≤ 100); parameterized SQL
- [x] `InventoryModule` (read): live quantities; availability rules (exact count only when ≤ 5)
- [x] `ReviewsModule` (read): approved reviews only, sorting, rating summary + distribution
- [x] REST: all public catalogue endpoints from doc §10 (product and category paths accept id or slug)
- [x] Redis caching: category tree (10 min) and product content (5 min), with `invalidate()` hooks for Phase 3. Stock and visibility are always read live; Redis failures fall back to the database
- [x] Unit tests (tree, mapping, availability, SQL builder, cache) and 45 integration tests (filters, search, sort, visibility, caching, validation, OpenAPI)

**Exit criteria:** every catalogue endpoint is documented in OpenAPI and covered by integration tests; smoke-tested against the seeded database.

> Smoke test on seed data: 69 listable products (category counts sum to 69), typo search finds all 6 backpacks, drafts return 404, warm responses take 1–4 ms locally.

---

## Phase 3 — Identity and administration API ✅

**Goal:** customer accounts, and secure admin management of the catalogue and inventory.

### 3.1 Identity

- [x] `User` (`role: CUSTOMER | ADMIN`, unique email, `passwordHash`), `Session` model
- [x] Argon2id hashing (tuned parameters documented: OWASP minimum, 19 MiB / t=2 / p=1)
- [x] Register / login / logout; session cookie + CSRF protection for cookie-authenticated mutations (HMAC token per session in `x-csrf-token`, plus an Origin check)
- [x] Global `AuthGuard` (closed by default, `@Public()` opt-out) with `@Roles()` and `@CurrentAuth()`; ownership checks live in services, not only guards
- [x] Redis-backed rate limiting on login and registration
- [x] `UsersModule`: `GET/PATCH /me`, password change, address book CRUD
- [x] Admin bootstrap via CLI/seed script (no public admin signup)
- [x] Tests: hashing, guard/role boundaries, session invalidation, rate limit

### 3.2 Administration

- [x] `AdminModule`: product/category CRUD, variants and images, status transitions
- [x] `InventoryAdjustment` model (actor, reason, delta, timestamp); adjustments applied atomically
- [x] `AuditLog` model for sensitive admin actions
- [x] Cache invalidation on catalogue writes
- [x] Image handling: URL-based (https only) for now; object storage (S3-compatible) noted as a follow-up

**Exit criteria:** non-admins get 403 on every admin endpoint (tested); an API test creates a product with variants and stock end to end, as an admin.

---

## Phase 4 — Cart, checkout and orders API ✅

**Goal:** a reliable, oversell-proof, idempotent shopping flow.

### 4.1 Cart

- [x] `Cart` (user or anonymous session reference, `status`), `CartItem`
- [x] Anonymous cart merges into the user's cart on login
- [x] Endpoints: get cart, add/update/remove item; quantities validated, inactive variants rejected
- [x] Server-computed line and cart totals (never trust client values)

### 4.2 Checkout and orders

- [x] `Order` (`status` state machine), `OrderItem` snapshots (name, sku, attributes, unit price), `IdempotencyKey` (unique per user + scope)
- [x] Order state machine in pure domain code with exhaustive transition tests:
      `PENDING_PAYMENT → PAID → FULFILLED`, `PENDING_PAYMENT → CANCELLED/EXPIRED`, etc.
- [x] `CheckoutService` follows doc §11.2: reload cart → re-fetch prices/stock → validate → compute totals →
      conditional `UPDATE … WHERE available_quantity >= qty` for each item (checking the affected row count) →
      create order + items, all in one transaction
- [x] `Idempotency-Key` header required on `POST /checkout`; a retry returns the original result
- [x] Order history and detail (owner-only); admin order list and status updates
- [x] Integration tests: **concurrent checkout cannot oversell** (parallel transactions against real Postgres), rollback when any item fails, idempotent replay

**Exit criteria:** an API-level journey (register → cart → checkout → order history) passes, with payment simulated as "pending"; the concurrency test is stable in CI.

---

## Phase 5 — MCP integration (read-only) ✅

**Goal:** an AI agent can search and inspect the catalogue through MCP.

- [x] `McpModule` using the official MCP TypeScript SDK, Streamable HTTP transport at `/mcp`
- [x] Tools: `search_products`, `get_product_details`, `get_product_categories`, `get_product_reviews`, `check_product_inventory`
- [x] Each tool: Zod input schema (from `packages/contracts`) → the **same** service used by REST → mapped output with size limits
- [x] Tool descriptions mark product/review text as untrusted content
- [x] Rate limiting per client/IP; structured audit log (tool, caller, correlation ID, outcome, resource IDs)
- [x] Server versioning and capability metadata
- [x] Tests: schema validation (valid and invalid), result mapping, a REST/MCP parity test (same service, same answer), no private fields leaked
- [x] Manual verification with MCP Inspector and one real client (e.g. Claude Code)
- [x] `docs/MCP.md`: connection setup, tool reference, examples

**Exit criteria:** MCP Inspector lists all five tools and calls succeed; parity tests pass.

---

## Phase 6 — Payments and agent actions (backend) ✅

**Goal:** sandbox payments and controlled agent-assisted shopping, fully working at the API level.

### 6.1 Payments

- [x] `PaymentsModule` behind a `PaymentProvider` interface; Razorpay test-mode adapter
- [x] `Payment` model, unique `providerReference`; `PaymentEvent` with unique provider event ID
- [x] Create the provider order/intent **after** the order transaction commits (no external calls inside DB transactions)
- [x] Webhook endpoint: raw-body signature verification, idempotent processing, explicit state transitions
- [x] Expiry job for unpaid orders that releases inventory (compensating action)
- [x] Tests: signature verification, duplicate webhooks, expiry/release

### 6.2 Agent actions

- [x] Personal access tokens: create/list/revoke endpoints, hashed at rest, scopes (`cart:write`, `orders:read`, `checkout:initiate`; no `catalog:read`, the catalogue is public)
- [x] Authenticated MCP tools: `get_cart`, `create_cart`, `add_item_to_cart`, `update_cart_item`, `remove_cart_item`, `get_order_status`
- [x] `begin_checkout` creates a pending checkout that the **human must confirm** through a dedicated endpoint (UI comes in Phase 7). There is no `place_order` tool for agents
- [x] Authorization enforced in services (ownership + scope), not only in tool handlers
- [x] Audit trail for every agent-initiated write

**Exit criteria:** a sandbox payment completes via webhook (tested with signed fixture payloads); an agent can build a cart and create a pending checkout that only the user can confirm.

---

## 🚩 Checkpoint 1 — Backend complete

**Claude stops here and reports to the user before starting anything else.**

- [x] All Phase 1–6 exit criteria met; CI green
- [x] OpenAPI spec complete and exported to `docs/api/openapi.json`
- [x] `docs/BACKEND_SUMMARY.md`: modules, endpoints, MCP tools, auth model, known gaps/follow-ups
- [x] Commit: `docs: add backend completion summary`
- [x] **Tell the user the backend is done** (summary of what was built, test status, open issues) and confirm before moving on

---

## 🚩 Checkpoint 2 — Design handoff (frontend kickoff)

**Claude tells the user we are starting the frontend and produces a design prompt for Claude Design.**
No frontend code is written until the design is back.

- [x] Generate `docs/design/DESIGN_PROMPT.md`, a self-contained prompt for Claude Design built from the finished API:
  - Product summary, positioning ("Commerce built for the agent era") and audiences (shoppers, admins, people who connect AI agents)
  - **Screen inventory**, each screen mapped to the endpoints it uses and the data fields it shows (from `packages/contracts`)
    - Storefront: home, category/listing, search, product detail (variants, stock, reviews)
    - Account: register, login, profile, addresses, order history/detail, **agent access tokens** (create/scope/revoke)
    - Cart and checkout: cart, checkout, payment, confirmation, **agent-initiated checkout confirmation**
    - Admin: dashboard, products, product editor (variants/images/stock), categories, inventory adjustments + history, orders
  - Key flows step by step (browse → buy, agent cart → human confirmation, admin product creation)
  - Every state each screen needs: loading, empty, error, out of stock, low stock, pending payment, payment failed, unauthorized
  - Constraints: Next.js App Router, Tailwind + shadcn/ui primitives, responsive (mobile-first), WCAG AA, light/dark
  - Deliverables requested: visual direction, design tokens (color, type, spacing, radius, shadow), component specs, page layouts per breakpoint
  - Direction chosen by the user: clean and product-first, in the spirit of nike.com, with Inter as the only typeface
  - Open brand questions left for the user to fill in (name styling, palette preferences, reference sites)
- [x] Commit: `docs(design): add claude design prompt for frontend`
- [x] **Tell the user the prompt is ready** and wait for them to bring back the design
- [x] Save the returned design under `docs/design/` (specs, tokens, exports) and commit it

---

## Phase 7 — Frontend (from the design)

**Goal:** implement the design against the finished API.

### 7.1 Scaffold and design system

- [x] `apps/web`: Next.js (App Router) + TypeScript + Tailwind + shadcn/ui
- [x] Design tokens from `docs/design/` turned into Tailwind theme/CSS variables (light/dark)
- [x] Base components themed to the design; layout shell (header, footer, navigation)
- [x] Typed API client on `packages/contracts`; TanStack Query provider; session/CSRF handling
- [x] Add web lint/typecheck/test/build to CI

### 7.2 Storefront

- [x] Home, listing/category pages (filters/sort/pagination in the URL, SSR), search, product detail
- [x] Loading skeletons, empty and error states; accessible and responsive
- [x] `next/image` with configured remote patterns; metadata/OG tags for SEO

### 7.3 Account

- [x] Login, register, profile, addresses (React Hook Form + Zod)
- [x] Order history and detail
- [x] Agent access tokens: create with scopes, list, revoke
- [x] Server-side route protection

### 7.4 Cart and checkout

- [x] Cart page/drawer (optimistic updates, with the server as the authority)
- [x] Checkout, the Razorpay widget, confirmation; the success redirect is **not** treated as proof of payment
- [x] Confirmation page for agent-initiated checkouts

### 7.5 Admin

- [x] Dashboard, products table, product editor (variants, images, stock), categories, inventory adjustments + history, orders

### 7.6 End-to-end tests

- [x] Playwright journeys from doc §16: browse/search, product + variant, add to cart, register/login, sandbox checkout, order history, admin product create/update

**Exit criteria:** every screen in the design prompt is implemented; Playwright journeys pass in CI.

---

## Phase 8 — Production deployment and hardening

**Goal:** a production-style deployment on a VPS via Coolify, with operational docs.

- [x] Multi-stage Dockerfiles (`apps/api`, `apps/web`): non-root user, pinned base images, `.dockerignore`, `HEALTHCHECK`, graceful shutdown
- [x] Migration runs as a one-off release step (`prisma migrate deploy`), never per replica
- [x] CI: build images, vulnerability scan (e.g. Trivy), dependency audit
- [ ] Coolify: web, API (+ optional MCP entry point), Postgres and Redis on a private network; domains (`shop.`, `api.`, `mcp.`) with HTTPS. _Stack and guide ready (one domain, because the session cookie is host-bound); needs the server_
- [ ] Secrets managed in Coolify; separate staging and production. _Documented; needs the server_
- [x] Post-deploy smoke tests
- [ ] Backups shipped off-VPS (encrypted), with a **tested** restore procedure. _Built and restored in CI against a stand-in S3; needs the real bucket_
- [ ] Monitoring: container restarts, disk/CPU/memory, log retention. _Log rotation, health checks, alerts and backup heartbeat in place; Coolify notifications need the server_
- [x] k6 baseline for catalogue browse, search and inventory checks; results recorded in docs
- [x] Walk through the security checklist (doc §15)
- [x] Docs: `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md` (rollback, recovery), final README (architecture diagram, screenshots, API/MCP examples)

**Exit criteria:** MVP definition of done (doc §20) fully ticked.

---

## Cross-cutting rules (all phases)

- Business logic lives in `apps/api` service/domain code. Controllers and MCP tools only translate input and output.
- Every new endpoint or tool has validation, auth and tests in the same change.
- Schema changes go through Prisma migrations and stay backward-compatible where possible.
- Commit at every coherent checkpoint, including mid-phase (see `CLAUDE.md`).
- Update this file's checkboxes as items land.
- At each 🚩 checkpoint, stop and report to the user before continuing.
