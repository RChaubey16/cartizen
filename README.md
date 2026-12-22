# Cartizen

> Commerce built for the agent era.

Cartizen is a full-stack e-commerce platform with a web shop and an
[MCP](https://modelcontextprotocol.io) server that lets AI agents find products, check stock and
fill a cart, while a person confirms every order.

**Status:** the backend, the web app and the production setup are built. See the
[implementation plan](docs/IMPLEMENTATION_PLAN.md).

| Checkout                              | Agent checkout, confirmed by a person             | Admin                                               |
| ------------------------------------- | ------------------------------------------------- | --------------------------------------------------- |
| ![Checkout](docs/images/checkout.jpg) | ![Agent checkout](docs/images/agent-checkout.jpg) | ![Admin dashboard](docs/images/admin-dashboard.jpg) |

## Architecture

A modular monolith in a pnpm + Turborepo monorepo. REST and MCP call the same application
services, so each business rule lives in one place.

```mermaid
flowchart LR
  shopper([Shopper]) --> gateway
  agent([AI agent]) -- MCP + access token --> gateway
  razorpay([Razorpay]) -- signed webhooks --> gateway
  subgraph Server [One host, behind HTTPS]
    gateway[nginx gateway]
    gateway -- "/api, /mcp" --> api[NestJS API<br/>REST + MCP]
    gateway -- pages --> web[Next.js shop<br/>and admin]
    web -- server rendering --> api
    api --> pg[(PostgreSQL)]
    api --> redis[(Redis<br/>cache, rate limits)]
    backup[backup] -- encrypted dumps --> s3[(S3 storage<br/>elsewhere)]
    backup --> pg
  end
```

| Path                 | What                                                        |
| -------------------- | ----------------------------------------------------------- |
| `apps/api`           | NestJS (Fastify adapter): REST `/api/v1` and MCP at `/mcp`  |
| `apps/web`           | Next.js shop, account, agent and admin screens              |
| `packages/database`  | Prisma schema, migrations and client                        |
| `packages/contracts` | Zod schemas shared by web, REST and MCP                     |
| `packages/config`    | Shared TypeScript, ESLint and Prettier config               |
| `packages/shared`    | Non-domain utilities                                        |
| `infrastructure`     | Gateway, backup and database images, CI and load-test files |

Things worth a look:

- **No overselling:** stock is reserved with an atomic conditional update inside the checkout
  transaction, and concurrency is tested against a real Postgres.
- **Idempotent checkout and payments:** an `Idempotency-Key` on checkout; each webhook event is
  applied once; payments whose webhook never came are found by asking Razorpay.
- **Agents act, people decide:** scoped, expiring, revocable access tokens; agents can prepare a
  checkout but never place an order, and never see an address.
- **Operations:** one Compose stack, a backup before every migration, encrypted off-server
  backups that CI restores on every push, smoke tests and a load baseline.

Details: [technical architecture](docs/Cartizen_Technical_Architecture.md).

## Getting started

Requirements: Node.js 26 (`.nvmrc`), pnpm 12, Docker with Compose.

```bash
cp .env.example .env     # local defaults; never commit .env
pnpm install             # dependencies and git hooks
docker compose up -d     # Postgres 16 + Redis 7 on localhost
pnpm --filter @cartizen/database migrate:deploy
pnpm --filter @cartizen/database seed   # sample catalogue; replaces existing products
pnpm dev                 # shop on http://localhost:3000, API on http://localhost:4000
```

The API documentation is at http://localhost:4000/api/docs. Online payment is off until you add
Razorpay test keys ([payments](docs/PAYMENTS.md)).

Create an admin account (the API only ever creates customers). Pass the password through the
environment so it stays out of shell history:

```bash
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='…' \
  pnpm --filter @cartizen/api admin:create
```

## Using it from an AI agent

Create a token in the shop under Account → Access tokens, then:

```bash
claude mcp add --transport http cartizen http://localhost:4000/mcp \
  --header "Authorization: Bearer ctz_…"
```

Then ask, for example: _"Find a water bottle under ₹1,500 that's in stock, add it to my cart and
prepare the checkout."_ The agent uses `search_products`, `check_product_inventory`,
`add_item_to_cart` and `begin_checkout`, and gives you a link where you review and confirm. Without
a token, the catalogue tools still work. All tools: [MCP](docs/MCP.md).

## Tests

| Command                           | What                                                                  |
| --------------------------------- | --------------------------------------------------------------------- |
| `pnpm test`                       | Unit tests                                                            |
| `pnpm test:integration`           | API against real Postgres and Redis (Testcontainers)                  |
| `pnpm test:e2e`                   | Browser tests of the main journeys, desktop and phone                 |
| `infrastructure/ci/test-stack.sh` | Builds and starts the production stack; smoke test and backup restore |

CI runs all of them on every push, plus formatting, lint, type checks, a dependency audit and an
image scan.

## Deployment

The production stack is [`compose.production.yml`](compose.production.yml), deployed with Coolify.

- [Deployment](docs/DEPLOYMENT.md): first deployment, settings, staging and releases
- [Runbook](docs/RUNBOOK.md): monitoring, rollback, restore, payment alerts
- [Security review](docs/SECURITY.md) and [performance baseline](docs/PERFORMANCE.md)

## Scripts

| Command             | Description                 |
| ------------------- | --------------------------- |
| `pnpm dev`          | Run all apps in watch mode  |
| `pnpm build`        | Build all packages and apps |
| `pnpm lint`         | Lint all packages           |
| `pnpm typecheck`    | Type-check all packages     |
| `pnpm format`       | Format with Prettier        |
| `pnpm format:check` | Check formatting            |

## Limitations

Payments run in Razorpay test mode only. There are no emails (so no password reset or address
verification), reviews are read-only, images are added by URL, and agents use copied tokens rather
than OAuth. See [known limits](docs/SECURITY.md#known-limits) and the
[backend summary](docs/BACKEND_SUMMARY.md#known-gaps).

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org), as a single line
with no body or trailers. A `commit-msg` hook enforces this.
