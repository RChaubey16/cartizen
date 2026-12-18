# Cartizen — Phased Implementation Plan

Source of truth for *what* and *why*: [`Cartizen_Technical_Architecture.md`](./Cartizen_Technical_Architecture.md).
This document covers *how* and *in what order*. Tick boxes as work lands; each phase ends with a
working, committed, testable system.

Status legend: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Decisions made for this plan

The architecture doc left a few choices open. These are the picks, changeable before the relevant
phase starts.

| Topic | Decision | Reason |
| --- | --- | --- |
| Node / package manager | Node 26 LTS, pnpm 12, pinned via `.nvmrc`, `packageManager` and `engines` | Matches local toolchain |
| Auth (web) | Opaque server-side sessions in Postgres, cached in Redis, sent as `Secure; HttpOnly; SameSite=Lax` cookie + CSRF token on mutations | Real logout/session invalidation without JWT revocation lists |
| Auth (MCP, Phase 6) | Scoped personal access tokens (hashed at rest), with OAuth as a later upgrade | Works with current MCP clients; scopes map to tool permissions |
| MCP hosting | `McpModule` inside `apps/api`, Streamable HTTP at `/mcp`; optional second entry point (`main.mcp.ts`) for a separate `mcp.` deployment | Guarantees REST/MCP share the same services with no cross-app imports. `apps/mcp` from the doc is not needed. |
| Money | Integer minor units (`priceMinor: Int`) + `currency` (default `INR`) | Doc §9 |
| IDs | UUIDv7 primary keys | Non-sequential, index-friendly |
| Payments | Razorpay test mode (INR-native); Stripe kept as an alternative | INR is the default currency |
| Tests | Jest + Supertest + Testcontainers (API), Jest + Testing Library (web units), Playwright (E2E), k6 (perf) | Doc §16 |
| Lint/format | ESLint (flat config) + Prettier, shared from `packages/config` | Doc §5 |
| Commit enforcement | commitlint + husky `commit-msg` hook (Conventional Commits, single line) | Rules in `CLAUDE.md` |

---

## Phase 0 — Repository bootstrap

**Goal:** an empty but well-configured monorepo that enforces the project's conventions from the first commit.

- [ ] `git init`, `.gitignore`, `.editorconfig`, `.nvmrc`, `.npmrc`
- [ ] Root `package.json` (`packageManager`, `engines`), `pnpm-workspace.yaml`, `turbo.json`
- [ ] `packages/config`: shared `tsconfig` bases (node, nextjs, library), ESLint flat config, Prettier config
- [ ] husky + commitlint (`@commitlint/config-conventional`, plus `body-empty`, `footer-empty` and a ban on `Co-Authored-By` trailers)
- [ ] lint-staged for staged-file formatting
- [ ] Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `format`, `format:check`
- [ ] Skeleton `README.md`

**Commit checkpoints (examples):**
`chore: initialize pnpm workspace and turborepo` →
`chore(config): add shared typescript, eslint and prettier configs` →
`build: add husky, commitlint and lint-staged`

**Exit criteria:** `pnpm install && pnpm lint && pnpm typecheck` pass; a non-conventional or multi-line commit message is rejected by the hook.

---

## Phase 1 — Foundation

**Goal:** a running local stack (API + web + Postgres + Redis) with health checks, logs and CI.

### 1.1 Local infrastructure
- [ ] `docker-compose.yml`: `postgres:16` and `redis:7-alpine` with health checks and named volumes; ports bound to `127.0.0.1` only
- [ ] `.env.example` (no real secrets); `.env` git-ignored
- [ ] `infrastructure/scripts/` helpers (e.g. `db-reset.sh`)

### 1.2 Database package
- [ ] `packages/database`: Prisma schema, generated client, singleton client export, `migrate`/`generate`/`seed` scripts
- [ ] Baseline migration (e.g. `User` table only, to prove the pipeline)

### 1.3 API app (`apps/api`)
- [ ] NestJS with `@nestjs/platform-fastify`, global prefix `/api/v1`
- [ ] Typed config module: env validated with Zod at boot, fail fast
- [ ] `PrismaModule` and `RedisModule` (ioredis) with graceful shutdown hooks
- [ ] Pino logging (`nestjs-pino`): request ID / correlation ID, redaction of auth headers, cookies, passwords
- [ ] Global exception filter: one stable error shape `{ error: { code, message, details?, requestId } }`, no stack traces in responses
- [ ] Zod validation pipe that uses schemas from `packages/contracts`
- [ ] `ObservabilityModule`: `GET /health/live`, `GET /health/ready` (DB + Redis checks)
- [ ] OpenAPI (Swagger) served at `/api/docs` in non-production
- [ ] Helmet, CORS allowlist from config
- [ ] Jest unit setup; Testcontainers integration harness (Postgres + Redis) with a `health` integration test

### 1.4 Shared packages
- [ ] `packages/contracts`: Zod schemas + inferred types; pagination and error-envelope schemas
- [ ] `packages/shared`: non-domain utilities (money formatting, result types, ID helpers)

### 1.5 Web app (`apps/web`)
- [ ] Next.js (App Router) + TypeScript + Tailwind + shadcn/ui
- [ ] TanStack Query provider, typed API client built on `packages/contracts`
- [ ] Base layout (header, footer, container), plus a page that shows API health

### 1.6 CI
- [ ] GitHub Actions: install (cached pnpm), `format:check`, `lint`, `typecheck`, unit tests, integration tests (Testcontainers), `build`
- [ ] Turborepo caching in CI

**Exit criteria:** `docker compose up -d && pnpm dev` serves the web app and API; `/health/ready` reports green; CI is green.

---

## Phase 2 — Catalogue (read side)

**Goal:** a visitor can browse, search, filter and view products.

### 2.1 Data model
- [ ] `Category` (self-relation `parentId`, unique `slug`)
- [ ] `Product` (`status: DRAFT | ACTIVE | ARCHIVED`, unique `slug`, `categoryId`)
- [ ] `ProductVariant` (unique `sku`, `attributes Json`, `priceMinor Int`, `currency`)
- [ ] `ProductImage` (`productId`, optional `variantId`, `url`, `altText`, `sortOrder`)
- [ ] `Inventory` (one per variant, `availableQuantity Int` with a `CHECK >= 0` constraint)
- [ ] `Review` model only (read endpoints in 2.3; writing reviews comes later)
- [ ] Indexes: slug, category, status, sku, inventory variant; `pg_trgm` / full-text index for search
- [ ] Seed script with realistic fixtures (categories, ~100 products, variants, images, stock)

### 2.2 Backend modules
- [ ] `CatalogModule`: `CatalogService` (list, get by id/slug, categories tree). Only `ACTIVE` products are publicly visible
- [ ] `SearchModule`: query, category, price range, `inStockOnly`, sort, pagination (pageSize capped)
- [ ] `InventoryModule` (read): availability by variant
- [ ] `ReviewsModule` (read): approved reviews only
- [ ] REST: all public catalogue endpoints from doc §10
- [ ] Redis caching for category tree and hot product reads (explicit TTLs, invalidation hooks for Phase 3)
- [ ] Unit tests for publication rules and search parameter handling; integration tests for queries and filters

### 2.3 Storefront
- [ ] Home: featured products and categories
- [ ] Product listing and category pages with filters/sort/pagination in the URL (shareable, SSR)
- [ ] Search page
- [ ] Product detail: gallery, variant selector, price, availability, reviews
- [ ] Loading skeletons, empty and error states; accessible, keyboard-friendly, responsive
- [ ] `next/image` with configured remote patterns; metadata/OG tags for SEO

**Exit criteria:** catalogue fully browsable against seed data; Playwright journeys 1–2 (browse/search, open product and pick a variant) pass.

---

## Phase 3 — Identity and administration

**Goal:** customers have accounts; admins can manage the catalogue and inventory securely.

### 3.1 Identity
- [ ] `User` (`role: CUSTOMER | ADMIN`, unique email, `passwordHash`), `Session` model
- [ ] Argon2id hashing (tuned parameters documented)
- [ ] Register / login / logout; session cookie + CSRF protection for cookie-authenticated mutations
- [ ] `AuthGuard`, `RolesGuard`, `@CurrentUser()`; ownership checks live in services, not only guards
- [ ] Redis-backed rate limiting on login and registration
- [ ] `UsersModule`: `GET/PATCH /me`, address book CRUD
- [ ] Admin bootstrap via CLI/seed script (no public admin signup)
- [ ] Tests: hashing, guard/role boundaries, session invalidation, rate limit

### 3.2 Account UI
- [ ] Login, register and account pages (profile, addresses); React Hook Form + Zod
- [ ] Server-side route protection in Next.js middleware/layouts

### 3.3 Administration
- [ ] `AdminModule`: product/category CRUD, variants and images, status transitions
- [ ] `InventoryAdjustment` model (actor, reason, delta, timestamp); adjustments applied atomically
- [ ] `AuditLog` model for sensitive admin actions
- [ ] Cache invalidation on catalogue writes
- [ ] Admin UI: products table, product editor (variants, images, stock), categories, adjustment history
- [ ] Image handling: URL-based for now; object storage (S3-compatible) noted as a follow-up

**Exit criteria:** non-admins get 403 on every admin endpoint (tested); admin can create a product end-to-end; Playwright journey 7 (admin creates/updates a product) passes.

---

## Phase 4 — Cart and orders

**Goal:** a reliable, oversell-proof, idempotent shopping flow.

### 4.1 Cart
- [ ] `Cart` (user or anonymous session reference, `status`), `CartItem`
- [ ] Anonymous cart merges into the user's cart on login
- [ ] Endpoints: get cart, add/update/remove item; quantities validated, inactive variants rejected
- [ ] Server-computed line and cart totals (never trust client values)
- [ ] Web: cart page and drawer; optimistic updates through TanStack Query, with the server as the authority

### 4.2 Checkout and orders
- [ ] `Order` (`status` state machine), `OrderItem` snapshots (name, sku, attributes, unit price), `IdempotencyKey` (unique per user + scope)
- [ ] Order state machine in pure domain code with exhaustive transition tests:
      `PENDING_PAYMENT → PAID → FULFILLED`, `PENDING_PAYMENT → CANCELLED/EXPIRED`, etc.
- [ ] `CheckoutService` follows doc §11.2: reload cart → re-fetch prices/stock → validate → compute totals →
      conditional `UPDATE … WHERE available_quantity >= qty` for each item (checking the affected row count) →
      create order + items, all in one transaction
- [ ] `Idempotency-Key` header required on `POST /checkout`; a retry returns the original result
- [ ] Order history and detail (owner-only); admin order list and status updates
- [ ] Integration tests: **concurrent checkout cannot oversell** (parallel transactions against real Postgres), rollback when any item fails, idempotent replay
- [ ] Web: checkout (address selection, review, place order), confirmation, order history/detail

**Exit criteria:** Playwright journeys 3–6 pass (payment simulated as "pending"); the concurrency test is stable in CI.

---

## Phase 5 — MCP integration (read-only)

**Goal:** an AI agent can search and inspect the catalogue through MCP.

- [ ] `McpModule` using the official MCP TypeScript SDK, Streamable HTTP transport at `/mcp`
- [ ] Tools: `search_products`, `get_product_details`, `get_product_categories`, `get_product_reviews`, `check_product_inventory`
- [ ] Each tool: Zod input schema (from `packages/contracts`) → the **same** service used by REST → mapped output with size limits
- [ ] Tool descriptions mark product/review text as untrusted content
- [ ] Rate limiting per client/IP; structured audit log (tool, caller, correlation ID, outcome, resource IDs)
- [ ] Server versioning and capability metadata
- [ ] Tests: schema validation (valid and invalid), result mapping, a REST/MCP parity test (same service, same answer), no private fields leaked
- [ ] Manual verification with MCP Inspector and one real client (e.g. Claude Code)
- [ ] `docs/MCP.md`: connection setup, tool reference, examples

**Exit criteria:** MCP Inspector lists all five tools and calls succeed; parity tests pass.

---

## Phase 6 — Payments and agent actions

**Goal:** real (sandbox) payments and controlled agent-assisted shopping.

### 6.1 Payments
- [ ] `PaymentsModule` behind a `PaymentProvider` interface; Razorpay test-mode adapter
- [ ] `Payment` model, unique `providerReference`; `PaymentEvent` with unique provider event ID
- [ ] Create the provider order/intent **after** the order transaction commits (no external calls inside DB transactions)
- [ ] Webhook endpoint: raw-body signature verification, idempotent processing, explicit state transitions
- [ ] Expiry job for unpaid orders that releases inventory (compensating action)
- [ ] Web checkout integrates the provider widget; the success redirect is **not** treated as proof of payment
- [ ] Tests: signature verification, duplicate webhooks, expiry/release

### 6.2 Agent actions
- [ ] Personal access tokens: create/revoke in account UI, hashed at rest, scopes (`catalog:read`, `cart:write`, `orders:read`, `checkout:initiate`)
- [ ] Authenticated MCP tools: `get_cart`, `create_cart`, `add_item_to_cart`, `update_cart_item`, `remove_cart_item`, `get_order_status`
- [ ] `begin_checkout` returns a pending checkout plus a confirmation link; **the human confirms in the web UI**. There is no `place_order` tool for agents
- [ ] Authorization enforced in services (ownership + scope), not only in tool handlers
- [ ] Audit trail for every agent-initiated write

**Exit criteria:** a sandbox payment completes end to end via webhook; an agent can build a cart and hand off checkout for human confirmation.

---

## Phase 7 — Production deployment and hardening

**Goal:** a production-style deployment on a VPS via Coolify, with operational docs.

- [ ] Multi-stage Dockerfiles (`apps/api`, `apps/web`): non-root user, pinned base images, `.dockerignore`, `HEALTHCHECK`, graceful shutdown
- [ ] Migration runs as a one-off release step (`prisma migrate deploy`), never per replica
- [ ] CI: build images, vulnerability scan (e.g. Trivy), dependency audit
- [ ] Coolify: web, API (+ optional MCP entry point), Postgres and Redis on a private network; domains (`shop.`, `api.`, `mcp.`) with HTTPS
- [ ] Secrets managed in Coolify; separate staging and production
- [ ] Post-deploy smoke tests
- [ ] Backups shipped off-VPS (encrypted), with a **tested** restore procedure
- [ ] Monitoring: container restarts, disk/CPU/memory, log retention
- [ ] k6 baseline for catalogue browse, search and inventory checks; results recorded in docs
- [ ] Walk through the security checklist (doc §15)
- [ ] Docs: `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md` (rollback, recovery), final README (architecture diagram, screenshots, API/MCP examples)

**Exit criteria:** MVP definition of done (doc §20) fully ticked.

---

## Cross-cutting rules (all phases)

- Business logic lives in `apps/api` service/domain code. Controllers and MCP tools only translate input and output.
- Every new endpoint or tool has validation, auth and tests in the same change.
- Schema changes go through Prisma migrations and stay backward-compatible where possible.
- Commit at every coherent checkpoint, including mid-phase (see `CLAUDE.md`).
- Update this file's checkboxes as items land.
