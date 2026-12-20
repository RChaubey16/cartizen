# Cartizen MCP server

Cartizen exposes its catalogue to AI agents through the
[Model Context Protocol](https://modelcontextprotocol.io). The tools call the same application
services as the REST API, so both always give the same answers.

|                |                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------- |
| Endpoint       | `POST /mcp` (local: `http://localhost:4000/mcp`)                                                  |
| Transport      | Streamable HTTP, stateless (no session id; `GET` and `DELETE` answer 405)                         |
| Protocol       | `2026-07-28`, and older clients that start with `initialize` (tested: `2025-06-18`, `2025-11-25`) |
| Authentication | None: every tool is read-only and returns public data only                                        |
| Server version | `1.0.0` (semver of the tool contract)                                                             |

Carts, orders and accounts are not available through MCP yet.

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

## Tools

Arguments are strict: an unknown or wrongly typed argument is an error. The exact JSON Schemas come
from `tools/list`; their source is `packages/contracts/src/mcp/tools.ts`.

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
- Only listable products are visible, and results contain only the documented fields.
- Unexpected errors are logged on the server and reported to the agent as `INTERNAL_ERROR`.
- Browser requests from origins outside `CORS_ORIGINS` are rejected, including same-host ones (DNS
  rebinding).
- Every tool call logs one `mcp.tool_call` line: tool, caller, request id, outcome, duration and
  resource ids. Arguments are not logged.

## Adding a tool

1. Add strict input and output schemas to `packages/contracts/src/mcp/tools.ts`.
2. Define the tool with `defineTool` in `apps/api/src/modules/mcp`. It only maps input to an
   application service and the answer back.
3. Add a REST parity case to `apps/api/test/mcp.int-spec.ts`.
4. Bump `MCP_SERVER_VERSION` and update this page.
