# Cartizen

> Commerce built for the agent era.

Cartizen is a full-stack e-commerce platform with a REST API for the web storefront and an
[MCP](https://modelcontextprotocol.io) server that lets AI agents discover products, check
availability and, with human confirmation, shop.

**Status:** the backend ([summary](docs/BACKEND_SUMMARY.md)) and the web app are built; deployment comes next. See the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Architecture

A modular monolith in a pnpm + Turborepo monorepo:

| Path                 | What                                                       |
| -------------------- | ---------------------------------------------------------- |
| `apps/api`           | NestJS (Fastify adapter): REST `/api/v1` and MCP at `/mcp` |
| `apps/web`           | Next.js storefront and admin UI                            |
| `packages/database`  | Prisma schema, migrations and client                       |
| `packages/contracts` | Zod schemas shared by web, REST and MCP                    |
| `packages/config`    | Shared TypeScript, ESLint and Prettier config              |
| `packages/shared`    | Non-domain utilities                                       |

REST and MCP call the same application services, so business rules live in one place. Full
details: [technical architecture](docs/Cartizen_Technical_Architecture.md).

## Requirements

- Node.js 26 (`.nvmrc`)
- pnpm 12
- Docker with Compose

## Getting started

```bash
cp .env.example .env     # local defaults; never commit .env
pnpm install             # installs dependencies and git hooks
docker compose up -d     # Postgres 16 + Redis 7 on localhost
pnpm --filter @cartizen/database migrate:deploy
pnpm --filter @cartizen/database seed   # sample catalogue; replaces existing products
pnpm dev                 # shop on http://localhost:3000, API on http://localhost:4000
```

Check it's running:

```bash
curl localhost:4000/health/ready   # {"status":"ok","checks":{...}}
open http://localhost:4000/api/docs # Swagger UI
```

Connect an AI agent ([setup, access tokens and tool reference](docs/MCP.md)):

```bash
claude mcp add --transport http cartizen http://localhost:4000/mcp
```

Online payment is off until you add Razorpay test keys ([payments](docs/PAYMENTS.md)).

Create an admin account (the API only ever creates customers). Pass the password
through the environment so it stays out of shell history:

```bash
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='…' \
  pnpm --filter @cartizen/api admin:create
```

## Scripts

| Command             | Description                                    |
| ------------------- | ---------------------------------------------- |
| `pnpm dev`          | Run all apps in watch mode                     |
| `pnpm build`        | Build all packages and apps                    |
| `pnpm lint`         | Lint all packages                              |
| `pnpm typecheck`    | Type-check all packages                        |
| `pnpm test`         | Run unit tests                                 |
| `pnpm test:e2e`     | Run browser tests (needs Docker up and Chrome) |
| `pnpm format`       | Format with Prettier                           |
| `pnpm format:check` | Check formatting                               |

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org), as a single line
with no body or trailers. A `commit-msg` hook enforces this.
