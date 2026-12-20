# Backend summary

State of the Cartizen backend at the end of Phase 6. Details live in the
[architecture](Cartizen_Technical_Architecture.md), [MCP](MCP.md) and [payments](PAYMENTS.md) docs;
every endpoint with its schemas is in [openapi.json](api/openapi.json).

## What works

- **Catalogue:** categories, products with variants, full-text search with filters, reviews (read
  only), live stock.
- **Accounts:** register, login, profile, password, addresses.
- **Cart and checkout:** anonymous carts that merge at login, idempotent checkout, stock reserved
  for 30 minutes by default, order history, cancelling.
- **Payments:** Razorpay test mode, with verified webhooks and automatic refunds of late payments.
- **Admin:** products, variants, images, categories, stock adjustments with history, orders, audit log.
- **AI agents:** an MCP server with five public catalogue tools, and seven tools that act for a user
  with a scoped access token. Orders always need the user's confirmation.

## Modules (`apps/api/src/modules`)

| Module                                      | Owns                                                             |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `catalog`, `search`, `reviews`, `inventory` | Products, search, reviews, stock                                 |
| `identity`, `users`                         | Sessions, passwords, access tokens; profile and addresses        |
| `cart`, `orders`, `payments`                | Carts; checkout and order status; payments, webhooks and refunds |
| `agents`                                    | What an agent may do for a user; confirming agent checkouts      |
| `admin`, `mcp`                              | Transport only, over the services above                          |
| `audit`, `observability`                    | Audit log; health checks                                         |

## REST endpoints

Under `/api/v1`, except the health checks. 58 operations in total.

| Area      | Endpoints                                                                                                                                                   | Access           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Health    | `GET /health/live`, `/health/ready`                                                                                                                         | Public           |
| Auth      | `POST /auth/register`, `/auth/login`, `/auth/logout`; `GET /auth/session`                                                                                   | Public / session |
| Catalogue | `GET /products`, `/products/:product`, `/products/:product/reviews`, `/categories`, `/categories/:category/products`, `/variants/:id/inventory`             | Public           |
| Cart      | `GET`, `DELETE /cart`; `POST /cart/items`; `PATCH`, `DELETE /cart/items/:id`                                                                                | Anyone           |
| Profile   | `GET`, `PATCH /me`; `POST /me/password`; `/me/addresses` (list, create, read, update, delete)                                                               | Session          |
| Orders    | `POST /checkout`; `GET /orders`, `/orders/:id`; `POST /orders/:id/cancel`, `/orders/:id/payment`                                                            | Session          |
| Agents    | `GET`, `POST /me/access-tokens`; `DELETE /me/access-tokens/:id`; `GET /me/agent-checkouts`, `/me/agent-checkouts/:id`; `POST …/:id/confirm`, `…/:id/reject` | Session          |
| Admin     | `/admin/categories`, `/admin/products` (with status, variants, images), `/admin/variants/:id/inventory-adjustments`, `/admin/orders`, `/admin/audit-logs`   | `ADMIN` session  |
| Webhook   | `POST /webhooks/razorpay`                                                                                                                                   | Signature        |

## MCP tools (`/mcp`)

| Access              | Tools                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Public              | `search_products`, `get_product_details`, `get_product_categories`, `get_product_reviews`, `check_product_inventory` |
| `cart:write`        | `get_cart`, `create_cart`, `add_item_to_cart`, `update_cart_item`, `remove_cart_item`                                |
| `checkout:initiate` | `begin_checkout`                                                                                                     |
| `orders:read`       | `get_order_status`                                                                                                   |

## Auth model

- **People** use a server-side session in an HttpOnly cookie. Writes also need the CSRF token from
  `GET /auth/session` in `x-csrf-token`, and an allowed `Origin`. Every route needs a session unless
  it is marked public.
- **Agents** use a personal access token, on `/mcp` only. It has scopes, expires, can be revoked at
  once, and is stored as a hash.
- **Razorpay** signs its webhooks.
- Ownership is checked in the services; other people's data is `NOT_FOUND`.

## Tests

304 unit tests and 239 integration tests, all passing. The integration tests run the real app
against disposable Postgres and Redis, including concurrent checkouts, webhooks and confirmations.
The MCP tests use a real MCP client on both supported protocol versions.

**Not tested:** anything against the real Razorpay. Its API is replaced in tests and the webhooks are
signed fixtures. Its documentation didn't confirm the exact payload of refund events, so check those
first once test keys are set up.

## Known gaps

| Gap                                                                              | Consequence, and what to do                                                                                        |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| No admin refund endpoint                                                         | Refund in the Razorpay dashboard; the webhook updates the order                                                    |
| No reconciliation with Razorpay                                                  | If a webhook never arrives, the order expires although the customer was charged, and nothing refunds them. Phase 8 |
| Mismatched amounts, double payments and failed dashboard refunds are only logged | Needs alerting on "Payment needs manual attention". Phase 8                                                        |
| Orders under ₹1 can't be paid online                                             | Razorpay's minimum                                                                                                 |
| Changing the password doesn't revoke access tokens                               | The user revokes them separately; the UI should say so                                                             |
| No password reset or email verification, and no emails at all                    | Needs an email provider                                                                                            |
| Reviews can't be written or moderated through the API                            | Only seeded reviews are shown                                                                                      |
| Images are added by URL                                                          | There is no upload                                                                                                 |
| Agents authenticate with copied tokens                                           | OAuth is the planned upgrade                                                                                       |
