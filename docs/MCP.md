# Cartizen MCP server

Cartizen exposes its catalogue to AI agents through the
[Model Context Protocol](https://modelcontextprotocol.io). The tools call the same application
services as the REST API, so both always give the same answers.

|                |                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Endpoint       | `POST /mcp` (local: `http://localhost:4000/mcp`)                                                    |
| Transport      | Streamable HTTP, stateless (no session id; `GET` and `DELETE` answer 405)                           |
| Protocol       | `2026-07-28`, and older clients that start with `initialize` (tested: `2025-06-18`, `2025-11-25`)   |
| Authentication | Optional. Anonymous callers get the catalogue tools; a Cartizen access token adds the account tools |
| Server version | `1.1.0` (semver of the tool contract)                                                               |

An agent can fill a cart and prepare a checkout, but it can never place an order: only the signed-in
user can confirm.

## Connect

Start the API first (`docker compose up -d`, then `pnpm dev`).

**Claude Code**

```bash
claude mcp add --transport http cartizen http://localhost:4000/mcp
```

**Clients configured with JSON**

```json
{
  "mcpServers": {
    "cartizen": { "type": "http", "url": "http://localhost:4000/mcp" }
  }
}
```

**MCP Inspector**

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:4000/mcp --transport http --method tools/list

npx @modelcontextprotocol/inspector --cli http://localhost:4000/mcp --transport http \
  --method tools/call --tool-name search_products --tool-arg query=backpack
```

Browser-based clients must run on an origin listed in `CORS_ORIGINS`.

### Act for a user

The user creates an access token with `POST /api/v1/me/access-tokens` while signed in (the web app
has a page for this: Account → Access tokens), and adds it to the connection:

```bash
claude mcp add --transport http cartizen http://localhost:4000/mcp \
  --header "Authorization: Bearer ctz_…"
```

| Scope               | Allows                                                                                |
| ------------------- | ------------------------------------------------------------------------------------- |
| `cart:write`        | `get_cart`, `create_cart`, `add_item_to_cart`, `update_cart_item`, `remove_cart_item` |
| `checkout:initiate` | `begin_checkout`                                                                      |
| `orders:read`       | `get_order_status`                                                                    |

There is no `catalog:read` scope, because the catalogue is public. Tokens are shown once, expire
(90 days by default, at most 365) and can be revoked at any time, which takes effect at once. An
invalid token is answered with 401, not treated as anonymous.

## Tools

Arguments are strict: an unknown or wrongly typed argument is an error. The exact JSON Schemas come
from `tools/list`; their source is `packages/contracts/src/mcp/`.

### Catalogue

| Tool                      | Arguments                                                                                                   | Returns                                                                     | Same as REST                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------- |
| `search_products`         | `query?`, `category?` (id or slug), `minPrice?`, `maxPrice?`, `inStockOnly?`, `sort?`, `page?`, `pageSize?` | A page of products                                                          | `GET /products`               |
| `get_product_details`     | `product` (id or slug)                                                                                      | Description, options, and the price and availability of each variant        | `GET /products/:id`           |
| `get_product_categories`  | none                                                                                                        | All categories as a flat list with `parentId` and `path`                    | `GET /categories`             |
| `get_product_reviews`     | `product`, `sort?` (`newest`, `highest`, `lowest`), `page?`, `pageSize?`                                    | Approved reviews and a rating summary                                       | `GET /products/:id/reviews`   |
| `check_product_inventory` | `variantId`                                                                                                 | `IN_STOCK`, `LOW_STOCK` or `OUT_OF_STOCK`; the exact quantity only when low | `GET /variants/:id/inventory` |

`sort` for `search_products` is `relevance`, `newest`, `price_asc`, `price_desc` or `name_asc`.

**Money** is in integer minor units: `249900` INR is ₹2,499.00. Results also carry a formatted
`display` string. `minPrice` and `maxPrice` use minor units too.

### Account (access token needed)

| Tool               | Arguments                                | Returns                                               | Same as REST                 |
| ------------------ | ---------------------------------------- | ----------------------------------------------------- | ---------------------------- |
| `get_cart`         | none                                     | The user's cart with live prices, stock and issues    | `GET /cart`                  |
| `create_cart`      | none                                     | The user's cart, created if needed                    | –                            |
| `add_item_to_cart` | `variantId`, `quantity?` (default 1)     | The cart                                              | `POST /cart/items`           |
| `update_cart_item` | `itemId`, `quantity`                     | The cart                                              | `PATCH /cart/items/:id`      |
| `remove_cart_item` | `itemId`                                 | The cart                                              | `DELETE /cart/items/:id`     |
| `begin_checkout`   | none                                     | `checkoutId`, total, `expiresAt` and a `confirmUrl`   | –                            |
| `get_order_status` | `orderNumber` or `checkoutId` (just one) | Checkout and order status; never the address or phone | `GET /orders/:id`, shortened |

**Checkout with human confirmation**

1. `begin_checkout` stores a snapshot of the cart for one hour. It creates no order and reserves no
   stock. A new one replaces the previous one.
2. The agent gives the user the `confirmUrl`. Signed in, the user reviews the items, chooses the
   address and confirms (`POST /api/v1/me/agent-checkouts/:id/confirm`) or rejects. Access tokens
   are not accepted there.
3. If the cart, a price or the stock changed in the meantime, confirming fails with `CONFLICT` and
   the agent has to prepare a new checkout.
4. The order is then paid like any other ([payments](PAYMENTS.md)). The agent follows it with
   `get_order_status`.

### Example

```json
{
  "name": "search_products",
  "arguments": { "query": "backpack", "maxPrice": 300000, "inStockOnly": true }
}
```

```json
{
  "items": [
    {
      "id": "01a28cc2-5e90-7298-812a-8f11369ea76d",
      "slug": "rolltop-backpack",
      "name": "Rolltop Backpack",
      "category": {
        "id": "01a28cc2-5e85-71ce-8cf5-aa56354d0101",
        "slug": "backpacks",
        "name": "Backpacks"
      },
      "priceRange": {
        "min": { "amount": 239900, "currency": "INR", "display": "₹2,399.00" },
        "max": { "amount": 239900, "currency": "INR", "display": "₹2,399.00" }
      },
      "inStock": true,
      "rating": { "average": 4, "count": 9 }
    }
  ],
  "page": 1,
  "pageSize": 10,
  "total": 1
}
```

Results are sent as `structuredContent` and, for older clients, as the same JSON in a text block.

### Errors

A failed call has `isError: true`. Errors from the shop use the REST error envelope as text:

```json
{ "error": { "code": "NOT_FOUND", "message": "Product not found", "requestId": "…" } }
```

Invalid arguments are answered by the MCP SDK with a plain message naming the argument.

## Limits

| Limit               | Value                                                  |
| ------------------- | ------------------------------------------------------ |
| Requests            | 120 per minute per IP (429 with `Retry-After`)         |
| `pageSize`          | 10 by default, at most 25                              |
| Product description | 4,000 characters, then `descriptionTruncated: true`    |
| Review body         | 1,000 characters, then `bodyTruncated: true`           |
| Variants, images    | 50 and 5 per product; `variantCount` gives the total   |
| Categories          | 300; `total` gives the real number                     |
| JSON-RPC batches    | Not supported                                          |
| Subscriptions       | Not supported; the tool list doesn't change at runtime |

## Security

- **Untrusted text.** Product names, descriptions and reviews are written by sellers and customers
  and may try to instruct an agent. Tool descriptions and server instructions say so, and invisible
  characters that could hide text are removed. This lowers the risk but can't remove it: clients
  must still treat this text as data.
- **Tokens.** Only hashes are stored. Tokens work on `/mcp` only, never on the REST API, so an agent
  can't confirm its own checkout or create more tokens. Scope and ownership are checked in the
  application services.
- Every change an agent makes is written to the audit log with its token id.
- Only listable products are visible, and results contain only the documented fields.
- Unexpected errors are logged on the server and reported to the agent as `INTERNAL_ERROR`.
- Browser requests from origins outside `CORS_ORIGINS` are rejected, including same-host ones (DNS
  rebinding).
- Every tool call logs one `mcp.tool_call` line: tool, caller, request id, outcome, duration and
  resource ids. Arguments are not logged.

## Adding a tool

1. Add strict input and output schemas to `packages/contracts/src/mcp/`.
2. Define the tool with `definePublicTool` or `defineAgentTool` in `apps/api/src/modules/mcp`. It only maps input to an
   application service and the answer back.
3. Add a REST parity case to `apps/api/test/mcp.int-spec.ts`.
4. Bump `MCP_SERVER_VERSION` and update this page.
