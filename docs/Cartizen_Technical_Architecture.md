# Cartizen

## Technical Architecture and Implementation Plan

**Project:** Cartizen\
**Tagline:** Commerce built for the agent era.\
**Project type:** Full-stack e-commerce platform with an MCP server for
AI-agent interactions\
**Architecture:** Modular monolith\
**Deployment target:** Self-managed VPS using Coolify\
**Status:** Technical blueprint

------------------------------------------------------------------------

## 1. Executive summary

Cartizen is a modern e-commerce platform designed for both human
shoppers and AI agents. It will provide a conventional shopping
experience through a web application and expose selected commerce
capabilities through a Model Context Protocol (MCP) server.

An AI coding or shopping agent should be able to discover products,
inspect product details, check availability, and, in later phases,
perform authenticated shopping actions through well-defined MCP tools.

The project is intended to demonstrate production-minded software
engineering: clear domain boundaries, reliable data handling, secure
APIs, transactional order processing, automated testing, containerized
deployment, and an agent-friendly integration surface.

### Core principles

1.  **One business layer, multiple interfaces.** The web REST API and
    MCP server call the same application services. Business rules must
    not be duplicated in transport handlers.
2.  **Start with a modular monolith.** Keep deployment and operations
    manageable. Extract services only when real scaling or ownership
    needs justify it.
3.  **Correctness before cleverness.** Inventory, pricing, checkout,
    payments, and order state transitions require explicit rules and
    transactional safeguards.
4.  **Secure agent access.** MCP tools must follow the same
    authentication, authorization, validation, and audit requirements as
    conventional APIs.
5.  **Ship incrementally.** Deliver a complete read-only catalogue and
    shopping flow before adding agent-driven cart and checkout
    operations.

------------------------------------------------------------------------

## 2. Goals and non-goals

### Goals

-   Build a responsive, polished e-commerce storefront.
-   Support product categories, search, filtering, product variants,
    images, stock visibility, carts, checkout, and order history.
-   Provide customer and administrator authentication with role-based
    authorization.
-   Expose useful commerce operations through an MCP server.
-   Keep REST and MCP interfaces consistent by sharing application
    services.
-   Prevent overselling through atomic inventory operations.
-   Include automated tests, structured logs, health checks, and a
    repeatable deployment process.
-   Deploy the application to a VPS using Coolify and Docker.

### Initial non-goals

-   Microservices from day one.
-   Multi-vendor marketplace functionality.
-   Multi-region active-active deployment.
-   Building a payment processor.
-   Autonomous agent purchases without user confirmation.
-   Complex warehouse management, shipping-carrier orchestration, or tax
    engines in the MVP.

------------------------------------------------------------------------

## 3. Recommended technology stack

  ----------------------------------------------------------------------------
  Layer                   Technology                   Purpose
  ----------------------- ---------------------------- -----------------------
  Monorepo                pnpm workspaces + Turborepo  Shared packages and
                                                       task orchestration

  Web application         Next.js, React, TypeScript   Storefront and admin UI

  Styling                 Tailwind CSS + shadcn/ui     Consistent responsive
                                                       interface

  Client data             TanStack Query               Server-state fetching
                                                       and caching

  Local UI state          Zustand                      Cart and lightweight
                                                       client state where
                                                       appropriate

  Forms and validation    React Hook Form + Zod        Typed form validation

  Backend                 NestJS +                     Modular API application
                          `@nestjs/platform-fastify`   using Fastify adapter

  API style               REST + OpenAPI               Conventional web and
                                                       integration API

  Database                PostgreSQL                   Durable relational
                                                       commerce data

  ORM                     Prisma                       Schema, migrations, and
                                                       typed database access

  Cache / ephemeral state Redis                        Caching, rate limiting,
                                                       and short-lived
                                                       coordination

  Agent interface         Official MCP TypeScript SDK  MCP server and tools

  Authentication          JWT-based sessions or secure User authentication
                          cookie sessions; Argon2id    
                          for passwords                

  Testing                 Jest, Supertest,             Unit, integration, and
                          Testcontainers, Playwright   end-to-end coverage

  Logging                 Pino                         Structured application
                                                       logs

  Containers              Docker + Docker Compose      Reproducible local and
                                                       production runtime

  CI                      GitHub Actions               Lint, typecheck, tests,
                                                       and build

  Deployment              Coolify on a VPS             Application deployment
                                                       and service management
  ----------------------------------------------------------------------------

### Why NestJS with Fastify?

Use NestJS with its Fastify platform adapter rather than running a
separate Fastify server beside NestJS. Fastify can reduce HTTP framework
overhead in suitable workloads, but actual throughput depends on
database access, application logic, validation, serialization, network
conditions, and deployment configuration. Benchmark Cartizen under
realistic workloads instead of assuming a framework choice guarantees a
particular requests-per-second figure.

### Why a modular monolith?

The storefront, REST API, and MCP interface share the same core business
rules and data. A modular monolith keeps development, deployment,
transactions, and debugging straightforward while still enforcing
boundaries between domains. Split a module into a separate service only
when there is a concrete operational or scaling reason.

------------------------------------------------------------------------

## 4. High-level architecture

``` text
                     Human shoppers
                           |
                     Next.js Web
                           |
                     HTTPS / REST
                           |
AI agents ---- MCP ---- NestJS application
                           |
                Application / domain layer
                           |
        +------------------+------------------+
        |                  |                  |
     Catalog             Cart              Orders
        |                  |                  |
     Inventory          Identity           Payments
        |                  |                  |
        +------------------+------------------+
                           |
                 Prisma data access
                           |
                    PostgreSQL
                           |
                         Redis
```

The MCP server may run as a separate application process or deployment
target, but it should import/use the same application modules and
services. It must not implement a second version of product, inventory,
cart, or order rules.

### Request flow

1.  A user or agent sends a request to the web REST API or MCP endpoint.
2.  The transport layer validates the request and establishes the
    caller's identity and permissions.
3.  The relevant application service executes the use case.
4.  Domain rules are applied and database operations are performed.
5.  The transport layer returns a stable response appropriate to REST or
    MCP.

------------------------------------------------------------------------

## 5. Monorepo structure

A suggested structure:

``` text
cartizen/
├── apps/
│   ├── web/                    # Next.js storefront and admin UI
│   ├── api/                    # NestJS + Fastify REST API
│   └── mcp/                    # MCP server entry point
├── packages/
│   ├── database/               # Prisma schema, migrations, client
│   ├── contracts/              # Shared DTOs and Zod schemas
│   ├── config/                 # Shared TypeScript/lint configuration
│   └── shared/                 # Shared non-domain utilities
├── infrastructure/
│   ├── docker/
│   └── scripts/
├── docs/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

Keep domain-specific business logic in the backend application modules,
not in generic shared packages. Shared contracts should describe request
and response shapes, not become a place for business rules.

------------------------------------------------------------------------

## 6. Backend module boundaries

Suggested NestJS modules:

-   **IdentityModule:** registration, login, sessions/tokens, password
    hashing, roles.
-   **UsersModule:** customer profile and account data.
-   **CatalogModule:** products, categories, descriptions, images,
    attributes.
-   **SearchModule:** product search, filtering, sorting, and
    pagination.
-   **InventoryModule:** stock levels, reservations if implemented, and
    adjustments.
-   **CartModule:** active carts and cart items.
-   **CheckoutModule:** checkout validation and order creation
    orchestration.
-   **OrdersModule:** order lifecycle, order history, and order items.
-   **PaymentsModule:** payment provider integration, webhook handling,
    and payment state.
-   **ReviewsModule:** product reviews and moderation.
-   **AdminModule:** protected management operations.
-   **McpModule:** MCP server transport and tool definitions.
-   **ObservabilityModule:** health checks, logging, and metrics
    integration.

A module should expose application services or use cases to other
modules. Avoid direct cross-module database access that bypasses those
services.

------------------------------------------------------------------------

## 7. Product and feature scope

### 7.1 Storefront

-   Home page with featured products and categories.
-   Product listing and category pages.
-   Search, filtering, sorting, and pagination.
-   Product detail page with images, description, variants, price, and
    availability.
-   Responsive navigation and mobile layout.
-   Accessible loading, empty, and error states.

### 7.2 Customer accounts

-   Registration and login.
-   Secure password hashing with Argon2id.
-   Profile management.
-   Address book.
-   Order history and order detail.
-   Logout and session invalidation.

### 7.3 Cart and checkout

-   Add, update, and remove cart items.
-   Validate product and variant status.
-   Recalculate prices on the server.
-   Check stock before order placement.
-   Create an order with a durable item and price snapshot.
-   Integrate a payment provider in a later phase.
-   Show clear checkout and order confirmation states.

Never trust a price, discount, stock quantity, or final total supplied
by the browser or an AI agent. Recompute authoritative values on the
server.

### 7.4 Administration

-   Protected admin dashboard.
-   Product and category CRUD.
-   Variant and image management.
-   Inventory adjustment with audit information.
-   Order listing and status management.
-   Review moderation.
-   Role-protected operations and validation.

------------------------------------------------------------------------

## 8. MCP server design

### 8.1 Purpose

The MCP server makes Cartizen's commerce capabilities discoverable to
compatible AI agents. MCP is an integration surface, not a replacement
for the backend application or its authorization model.

Use the official MCP TypeScript SDK and a supported transport such as
Streamable HTTP for remote connections. Keep the MCP server versioned
and document its authentication requirements and tool schemas.

### 8.2 Initial read-only tools

Start with read-only tools. This makes the first integration useful
while limiting the risk of unintended purchases or data changes.

  ---------------------------------------------------------------------------
  Tool                        Purpose                 Authentication
  --------------------------- ----------------------- -----------------------
  `search_products`           Search and filter the   Public or scoped
                              product catalogue       

  `get_product_details`       Retrieve product and    Public or scoped
                              variant information     

  `get_product_categories`    List categories and     Public
                              hierarchy               

  `get_product_reviews`       Retrieve approved       Public
                              product reviews         

  `check_product_inventory`   Check availability for  Public or scoped
                              a product variant       
  ---------------------------------------------------------------------------

Example tool contract:

``` ts
search_products({
  query?: string,
  categoryId?: string,
  minPrice?: number,
  maxPrice?: number,
  inStockOnly?: boolean,
  page?: number,
  pageSize?: number
})
```

Example result:

``` json
{
  "items": [
    {
      "id": "prod_123",
      "name": "Everyday Backpack",
      "slug": "everyday-backpack",
      "price": {
        "amount": 2499,
        "currency": "INR"
      },
      "inStock": true
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1
}
```

Use integer minor units for money where practical. For INR, for example,
store paise as an integer and clearly document the currency and
conversion rules.

### 8.3 Later write-capable tools

Add write operations only after identity, authorization, audit logging,
and confirmation flows are implemented.

Potential tools:

-   `create_cart`
-   `add_item_to_cart`
-   `update_cart_item`
-   `remove_cart_item`
-   `get_cart`
-   `begin_checkout`
-   `get_order_status`

Do not expose an unrestricted `place_order` operation to anonymous
agents. Require an authenticated user context, verify ownership,
revalidate prices and inventory, and require explicit user confirmation
before committing a purchase. Payment confirmation must be handled by
the payment provider's trusted flow, not by trusting an agent's
statement.

### 8.4 MCP security requirements

-   Authenticate remote clients using a documented mechanism appropriate
    to the deployment and MCP client support.
-   Use scoped access tokens or delegated user authorization for private
    operations.
-   Enforce authorization in application services, not only in MCP
    handlers.
-   Never expose secrets, internal stack traces, private customer data,
    or unrestricted database access.
-   Validate every tool input with schemas.
-   Rate-limit requests and set sensible input/result size limits.
-   Log tool name, caller identity, request correlation ID, outcome, and
    relevant resource IDs. Avoid logging passwords, tokens, payment
    details, or unnecessary personal data.
-   Require confirmation for consequential actions such as checkout or
    order placement.
-   Treat product descriptions, reviews, and other retrieved content as
    untrusted data. They must not be allowed to override agent or system
    instructions.

### 8.5 REST and MCP parity

Both interfaces should call the same use cases:

``` text
REST controller ---------+
                         |
                         v
                  CatalogService
                         |
                         v
                    Repository

MCP tool handler --------+
```

This ensures that validation, business rules, permissions, and error
handling remain consistent.

------------------------------------------------------------------------

## 9. Data model

A practical initial relational model:

  -----------------------------------------------------------------------
  Entity                              Important fields / relationships
  ----------------------------------- -----------------------------------
  User                                id, email, passwordHash, role,
                                      createdAt

  Address                             id, userId, recipient, address
                                      fields, phone

  Category                            id, name, slug, parentId

  Product                             id, categoryId, name, slug,
                                      description, status

  ProductVariant                      id, productId, SKU, attributes,
                                      price, currency

  ProductImage                        id, productId, variantId, URL,
                                      altText, sortOrder

  Inventory                           id, variantId, availableQuantity,
                                      updatedAt

  Cart                                id, userId or anonymous session
                                      reference, status

  CartItem                            id, cartId, variantId, quantity

  Order                               id, userId, status, currency,
                                      totals, idempotencyKey

  OrderItem                           id, orderId, product/variant
                                      snapshot, quantity, unit price

  Payment                             id, orderId, provider,
                                      providerReference, status

  Review                              id, userId, productId, rating,
                                      body, status
  -----------------------------------------------------------------------

### Data-model guidance

-   Use UUIDs or another consistent non-sequential public identifier
    strategy.
-   Add unique constraints for email, SKU, slug, and provider references
    where appropriate.
-   Store order item snapshots so historical orders do not change when a
    product name or price changes.
-   Store money as integer minor units plus currency, or use a carefully
    selected fixed-precision decimal type. Never use floating-point
    arithmetic for money.
-   Add `createdAt` and `updatedAt` consistently.
-   Add indexes for common lookups: product slug, category, status, SKU,
    order user/date, and inventory variant.
-   Use soft deletion only where it has a clear business purpose. Prefer
    explicit status fields for products and orders.
-   Record inventory adjustments with actor, reason, quantity delta, and
    timestamp.

------------------------------------------------------------------------

## 10. API design

Use REST endpoints with consistent pagination, validation, and error
shapes.

### Public catalogue

``` text
GET    /api/v1/products
GET    /api/v1/products/:productId
GET    /api/v1/categories
GET    /api/v1/categories/:categoryId/products
GET    /api/v1/products/:productId/reviews
GET    /api/v1/variants/:variantId/inventory
```

### Authentication and account

``` text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/me
PATCH  /api/v1/me
GET    /api/v1/me/addresses
POST   /api/v1/me/addresses
PATCH  /api/v1/me/addresses/:addressId
DELETE /api/v1/me/addresses/:addressId
```

### Cart and orders

``` text
GET    /api/v1/cart
POST   /api/v1/cart/items
PATCH  /api/v1/cart/items/:itemId
DELETE /api/v1/cart/items/:itemId
POST   /api/v1/checkout
GET    /api/v1/orders
GET    /api/v1/orders/:orderId
```

### Administration

``` text
POST   /api/v1/admin/products
PATCH  /api/v1/admin/products/:productId
DELETE /api/v1/admin/products/:productId
POST   /api/v1/admin/categories
PATCH  /api/v1/admin/categories/:categoryId
POST   /api/v1/admin/inventory/adjustments
GET    /api/v1/admin/orders
PATCH  /api/v1/admin/orders/:orderId/status
```

Use DTO validation at the transport boundary and enforce business
invariants again in the application/domain layer where required. Publish
an OpenAPI specification for the REST API.

------------------------------------------------------------------------

## 11. Inventory, checkout, and payment correctness

This is one of the most important engineering areas in the project. A
polished UI does not compensate for unreliable order and inventory
behavior.

### 11.1 Prevent overselling

Do not implement stock deduction as an unprotected read followed by a
write. Two concurrent checkouts could both read the same available
quantity.

Use a database transaction and an atomic conditional update or row lock.
Conceptually:

``` sql
UPDATE inventory
SET available_quantity = available_quantity - :quantity
WHERE variant_id = :variant_id
  AND available_quantity >= :quantity;
```

Check that exactly one row was updated. If no row was updated, there is
insufficient stock. For multiple items, perform all relevant operations
within a transaction and roll back if any item cannot be reserved.

For a more advanced checkout flow, introduce expiring inventory
reservations. Reservations need expiry handling and a safe release
process.

### 11.2 Order creation

A robust order-creation flow should:

1.  Authenticate the customer.
2.  Load the cart from the database.
3.  Re-fetch current product, variant, price, and stock data.
4.  Validate that every item is purchasable.
5.  Calculate totals on the server.
6.  Reserve or decrement inventory atomically.
7.  Create the order and order-item snapshots in one transaction.
8.  Create a payment intent with the payment provider when applicable.
9.  Return the appropriate pending-payment or confirmed state.

Do not hold a database transaction open while waiting on a slow external
payment provider. Use a deliberate state machine and compensating
actions for failures.

### 11.3 Idempotency

Checkout and payment operations must be safe against retries.

-   Accept an idempotency key for checkout initiation.
-   Persist the key with the user and operation result.
-   Enforce a unique constraint for the relevant idempotency scope.
-   Return the original result when the same request is retried.
-   Make payment webhook processing idempotent using the provider's
    event identifier.

### 11.4 Payment webhooks

-   Verify webhook signatures using the provider's official verification
    process.
-   Do not trust client-side payment success redirects as proof of
    payment.
-   Persist provider event IDs and reject duplicate processing.
-   Make state transitions explicit and auditable.
-   Keep payment secrets server-side and outside source control.

For the MVP, use a payment provider's test/sandbox environment. Never
store raw card numbers or CVVs.

------------------------------------------------------------------------

## 12. Frontend architecture

Suggested Next.js route structure:

``` text
apps/web/
├── app/
│   ├── (store)/
│   │   ├── page.tsx
│   │   ├── products/
│   │   ├── categories/
│   │   ├── cart/
│   │   └── checkout/
│   ├── (account)/
│   │   ├── login/
│   │   ├── register/
│   │   └── account/
│   └── admin/
├── components/
│   ├── layout/
│   ├── product/
│   ├── cart/
│   └── ui/
├── features/
├── lib/
└── styles/
```

### Frontend guidelines

-   Use server rendering where it improves initial load and search
    discoverability.
-   Use TanStack Query for client-side server-state synchronization
    where needed.
-   Keep authoritative cart and price calculations on the backend.
-   Use accessible semantic HTML and keyboard-friendly controls.
-   Provide loading skeletons, empty states, and actionable error
    messages.
-   Optimize images and avoid shipping unnecessary client-side
    JavaScript.
-   Protect admin routes on the server as well as in the UI.
-   Avoid placing secrets or privileged API credentials in
    browser-exposed environment variables.

------------------------------------------------------------------------

## 13. Local development and Docker

Use Docker Compose for local infrastructure. The web app and backend may
run locally through the package manager during development, while
PostgreSQL and Redis run in containers.

Example service outline:

``` yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: cartizen
      POSTGRES_USER: cartizen
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U cartizen -d cartizen"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redis_data:/data

volumes:
  postgres_data:
  redis_data:
```

This is a starting point, not a complete production Compose file. Add
private networking, health checks, resource limits where supported,
backups, and secure credentials for the deployed environment.

### Container requirements

-   Use multi-stage Docker builds.
-   Run application containers as a non-root user.
-   Pin production image versions and update them deliberately.
-   Do not bake secrets into images.
-   Use `.dockerignore`.
-   Add health endpoints and container health checks.
-   Ensure graceful shutdown and connection cleanup.
-   Run migrations as a controlled one-off deployment step, not
    concurrently from every application replica.

------------------------------------------------------------------------

## 14. Deployment with Coolify

### 14.1 Suggested topology

Deploy to a VPS managed by Coolify:

``` text
Internet
   |
 HTTPS reverse proxy
   |
   +---- shop.your-domain.com ---- Next.js web
   |
   +---- api.your-domain.com ----- NestJS API
   |
   +---- mcp.your-domain.com ----- MCP endpoint
                                      |
                              shared application modules

Private application network:
   +---- PostgreSQL
   +---- Redis
```

The MCP endpoint can be served by the API deployment or a dedicated MCP
process, depending on how the application is structured. Keep database
and Redis ports private. Do not expose them publicly.

### 14.2 Deployment steps

1.  Provision a maintained Linux VPS and configure firewall rules.
2.  Install or configure Coolify.
3.  Connect the Cartizen Git repository.
4.  Configure separate web and backend build/deploy targets, or use a
    reviewed Compose deployment.
5.  Provision PostgreSQL and Redis with persistent storage.
6.  Configure private networking between application containers and data
    services.
7.  Add domain names and enable HTTPS.
8.  Set production environment variables through Coolify's secret
    management.
9.  Run database migrations as a one-off release step.
10. Deploy the API and MCP endpoint, then the web app.
11. Verify health checks, logs, database connectivity, and critical user
    flows.
12. Configure automated backups and test restoration.

### 14.3 Container networking

Inside a container, `localhost` refers to that same container. Use the
service hostname or private connection string supplied by the deployment
environment to connect to PostgreSQL and Redis.

### 14.4 Environment variables

Example names:

``` dotenv
NODE_ENV=production
PORT=3000

DATABASE_URL=postgresql://...
REDIS_URL=redis://...

APP_URL=https://shop.your-domain.com
API_URL=https://api.your-domain.com
MCP_PUBLIC_URL=https://mcp.your-domain.com

AUTH_SECRET=...
ACCESS_TOKEN_SECRET=...
REFRESH_TOKEN_SECRET=...

PAYMENT_PROVIDER_SECRET=...
PAYMENT_WEBHOOK_SECRET=...

LOG_LEVEL=info
```

Use separate credentials and secrets per environment. Generate strong
random secrets, rotate them when needed, and never commit `.env` files.
The exact variables depend on the selected authentication and
payment-provider implementation.

### 14.5 Operations

-   Schedule PostgreSQL backups and retain copies outside the VPS.
-   Test database restore procedures, not just backup creation.
-   Monitor disk space, memory, CPU, and container restarts.
-   Configure log retention.
-   Keep operating system and container images patched.
-   Document rollback and recovery procedures.
-   Use a staging environment before production releases where feasible.

------------------------------------------------------------------------

## 15. Security checklist

-   [ ] Passwords hashed using Argon2id with appropriate parameters.
-   [ ] HTTPS enforced for all public endpoints.
-   [ ] Secure, HttpOnly, SameSite cookies if cookie-based sessions are
    used.
-   [ ] CSRF protections applied where relevant to cookie-authenticated
    mutations.
-   [ ] Strict CORS allowlist.
-   [ ] DTO/schema validation on all inputs.
-   [ ] Rate limits on login, registration, search, and MCP endpoints.
-   [ ] Role and resource ownership checks on every protected operation.
-   [ ] Admin endpoints protected server-side.
-   [ ] Secrets stored outside source control and browser bundles.
-   [ ] SQL access performed through parameterized queries/ORM APIs.
-   [ ] Payment webhooks signature-verified.
-   [ ] Checkout and order operations idempotent.
-   [ ] Audit logs for sensitive administrative and agent actions.
-   [ ] No sensitive information in logs or error responses.
-   [ ] Dependency scanning and regular updates.
-   [ ] Database and Redis not exposed publicly.
-   [ ] Backups encrypted and restoration tested.

------------------------------------------------------------------------

## 16. Testing strategy

### Unit tests

Test domain rules and application services:

-   Price and total calculation.
-   Cart quantity validation.
-   Product publication rules.
-   Inventory availability.
-   Order state transitions.
-   Role and ownership checks.
-   MCP input validation and result mapping.

### Integration tests

Use a real PostgreSQL test instance where behavior depends on database
semantics. Test:

-   Prisma queries and constraints.
-   Concurrent inventory updates.
-   Checkout transactions and rollback behavior.
-   Idempotency key uniqueness.
-   Payment webhook deduplication.
-   Authentication and authorization boundaries.

Testcontainers can provide disposable dependencies for integration
tests.

### End-to-end tests

Use Playwright for key user journeys:

1.  Browse catalogue and search.
2.  Open a product and select a variant.
3.  Add items to cart.
4.  Register or log in.
5.  Complete a sandbox checkout.
6.  View order history.
7.  Admin creates or updates a product.

### MCP tests

-   Inspect tools and schemas using MCP Inspector.
-   Validate successful and invalid tool calls.
-   Verify authentication and authorization.
-   Confirm private customer data is not exposed.
-   Test rate limits and error handling.
-   Confirm that MCP operations call the same application services as
    REST.

### Performance tests

Use k6 or a similar tool to test catalogue browsing, product search, and
inventory checks with representative data. Measure latency percentiles,
error rates, database load, and resource usage. Establish a baseline
before optimizing.

------------------------------------------------------------------------

## 17. Observability and reliability

-   Emit structured JSON logs through Pino.
-   Include request IDs and trace/correlation IDs across REST and MCP
    requests.
-   Add readiness and liveness health endpoints.
-   Track request latency, error rate, database pool saturation, and
    cache behavior.
-   Record order and payment state transitions.
-   Avoid logging credentials, access tokens, payment data, or
    unnecessary personal information.
-   Define alert thresholds based on observed baseline behavior.
-   Make health checks verify critical dependencies without creating
    excessive load.

Potential health endpoints:

``` text
GET /health/live
GET /health/ready
```

The liveness endpoint should indicate whether the process is alive. The
readiness endpoint should indicate whether it can safely receive
traffic, including essential dependency checks.

------------------------------------------------------------------------

## 18. CI/CD pipeline

A GitHub Actions pipeline should run on pull requests and main-branch
changes:

1.  Install the pinned Node.js and pnpm versions.
2.  Restore dependency cache.
3.  Run formatting and lint checks.
4.  Run TypeScript type checking.
5.  Run unit tests.
6.  Run integration tests with disposable PostgreSQL/Redis dependencies
    as needed.
7.  Build the web app, API, and MCP server.
8.  Build container images.
9.  Run dependency and container vulnerability checks.
10. Deploy to staging after merge.
11. Run smoke tests.
12. Promote to production through a controlled deployment step.

Do not automatically run destructive database migrations without a
reviewed release process. Prefer backward-compatible schema changes that
allow application rollback.

------------------------------------------------------------------------

## 19. Implementation roadmap

### Phase 1: Foundation

-   Create the pnpm/Turborepo monorepo.
-   Configure TypeScript, linting, formatting, and shared contracts.
-   Set up NestJS with the Fastify adapter.
-   Configure Prisma, PostgreSQL, and Redis.
-   Add Docker Compose for local infrastructure.
-   Add health endpoints and structured logging.

**Deliverable:** A running local application with database connectivity
and CI checks.

### Phase 2: Catalogue

-   Implement category, product, variant, and image models.
-   Build product and category APIs.
-   Build storefront home, listing, search, and detail pages.
-   Add pagination, filters, validation, and indexes.

**Deliverable:** A usable product-browsing experience.

### Phase 3: Identity and administration

-   Implement registration, login, sessions, and authorization.
-   Build protected admin product/category screens.
-   Add inventory management and audit history.

**Deliverable:** Admins can manage catalogue data securely.

### Phase 4: Cart and orders

-   Implement cart persistence.
-   Add server-side price and stock validation.
-   Implement transactional order creation and inventory safeguards.
-   Add order history and detail pages.
-   Add idempotency.

**Deliverable:** A reliable end-to-end shopping flow.

### Phase 5: MCP integration

-   Add the MCP server using the official TypeScript SDK.
-   Implement read-only catalogue tools.
-   Validate tool schemas and responses.
-   Test using MCP Inspector and a compatible client.
-   Document connection and authentication setup.

**Deliverable:** An AI agent can search and inspect Cartizen's
catalogue.

### Phase 6: Payments and agent actions

-   Integrate a payment provider in sandbox mode.
-   Implement verified, idempotent webhooks.
-   Add authenticated cart tools.
-   Add explicit confirmation for checkout and other consequential
    actions.
-   Add audit trails for agent-initiated operations.

**Deliverable:** Controlled agent-assisted shopping.

### Phase 7: Production deployment

-   Configure Coolify and production domains.
-   Deploy web, API, and MCP endpoint.
-   Configure private PostgreSQL/Redis networking.
-   Run migrations, smoke tests, and security checks.
-   Configure backups, monitoring, and recovery procedures.

**Deliverable:** A production-style deployment with operational
documentation.

------------------------------------------------------------------------

## 20. MVP definition of done

The MVP is complete when:

-   [ ] A visitor can browse, search, filter, and view products.
-   [ ] Product variants and prices are represented correctly.
-   [ ] An administrator can securely manage products and inventory.
-   [ ] A customer can register, log in, and manage a cart.
-   [ ] Checkout creates an order using server-verified prices and
    stock.
-   [ ] Concurrent purchases cannot oversell inventory.
-   [ ] Order history is available to the owning customer only.
-   [ ] MCP read-only tools expose product search, details, categories,
    reviews, and inventory.
-   [ ] MCP and REST use the same application services.
-   [ ] Automated unit, integration, and end-to-end tests cover critical
    paths.
-   [ ] CI validates formatting, types, tests, and builds.
-   [ ] Docker-based deployment works in the target environment.
-   [ ] Production secrets are managed securely.
-   [ ] Health checks, logs, backups, and restore documentation exist.
-   [ ] README explains local setup, architecture, tests, MCP usage, and
    deployment.

------------------------------------------------------------------------

## 21. Portfolio presentation

Cartizen should be presented as an engineering project, not just a
shopping UI.

In the README and project walkthrough, emphasize:

-   Modular monolith architecture with clear domain boundaries.
-   NestJS with Fastify adapter and measured performance decisions.
-   PostgreSQL data modeling and Prisma migrations.
-   Transaction-safe inventory and idempotent checkout.
-   REST and MCP interfaces sharing the same application services.
-   Secure agent access and human confirmation for consequential
    actions.
-   Automated tests, CI/CD, Docker, and Coolify deployment.
-   Operational concerns such as logs, health checks, backups, and
    recovery.

Include an architecture diagram, screenshots, API documentation, MCP
tool examples, local setup instructions, and a live demo if practical.
Explain trade-offs and limitations honestly.

------------------------------------------------------------------------

## 22. Final architecture decisions

  Decision          Choice
  ----------------- -----------------------------------------------------
  Product name      Cartizen
  Positioning       E-commerce built for the agent era
  Frontend          Next.js + React + TypeScript
  Backend           NestJS using Fastify adapter
  Architecture      Modular monolith
  Database          PostgreSQL
  ORM               Prisma
  Cache             Redis
  Agent interface   Official MCP TypeScript SDK
  API               REST + MCP
  Validation        Zod and NestJS DTO validation
  Testing           Jest, Testcontainers, Playwright, MCP Inspector, k6
  Containers        Docker
  CI/CD             GitHub Actions
  Deployment        Coolify on a self-managed VPS

## 23. Closing recommendation

Build Cartizen in this order: catalogue, identity, cart, reliable
checkout, read-only MCP tools, then authenticated agent actions. Do not
start with microservices or autonomous purchasing. A well-tested modular
monolith with safe inventory handling and a genuinely useful MCP
interface will be a stronger portfolio project than a larger system with
fragile fundamentals.

**Cartizen: Commerce built for the agent era.**
