# Cartizen design handoff

Read this first, then build screen by screen from the files in `screens/`.

## What's here

- `globals.css`: the theme for Tailwind v4 + shadcn/ui, light and dark. Copy it to `app/globals.css`.
- `screens/*.dc.html`: one file per screen or board, exported from the design canvas. Treat them as the **visual spec**: read the markup and inline styles for layout, spacing, sizes and copy. They are not production code (no Tailwind, no React) and don't open properly in a browser on their own.
- `screens/canvas.json`: the index (titles, sizes, which page each board sits on).

## Rules that apply everywhere

- Inter only, loaded with `next/font` as `--font-inter`. Prices, quantities and tables use `.num` (tabular figures). Tokens, SKUs and order numbers use `.tok` (adds the slashed zero).
- Black, white and grey; no accent colour. Red, amber and green only for error, warning and success.
- Pill buttons: one solid primary per view. Product tiles have no border, radius or shadow; product images sit on `bg-product-ground`.
- Currency: `new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` → `₹1,24,999.00`. Dates: `19 Dec 2026`.
- Shipping shows "Free" for now, in a row that can hold an amount later.
- WCAG 2.2 AA: 44 px targets below 1024 px, visible focus ring, status = icon + word (never colour alone).
- Breakpoints: 390 base, 768 md, 1024 lg, 1440 xl. Content max 1920 px.
- Don't add features the brief excludes (discounts, wishlist, password reset, guest checkout, etc.).

## Read these boards first

| File | What it defines |
|---|---|
| `Tokens.dc.html` | Every token, the type scale, grid, radius, shadow, motion |
| `Components-Controls.dc.html` | Buttons, fields, select, checkbox, stepper, option picker, price, rating, availability, status badges, chips, pagination, copy field, countdown |
| `Components-Patterns.dc.html` | Product tile, filter panel, dialog / sheet / drawer, toast, table, empty state, skeleton, header, footer, admin sidebar |
| `Dev-Notes.dc.html` | Accessibility, responsive, motion, shadcn mapping, data rules, open questions |
| `States.dc.html` | 404, admin only, 429, page and section errors, signed-out redirect, product states |
| `Main.dc.html` | Visual direction |

## Screens → routes

| Route | Desktop | Mobile / tablet |
|---|---|---|
| `/` | Home-1440 | Home-390 |
| `/categories/[category]` | Listing-1440 | Listing-390, Listing-Filters-390 |
| `/search?q=` | Search-1440 | Search-Open-390, Search-390, Search-Empty-390 |
| `/products/[slug]` | Product-1440 | Product-390, Dark-Product-390 |
| Cart drawer · `/cart` | Cart-Drawer-1440, Cart-1440 | Cart-390 |
| `/checkout` | Checkout-1440 | Checkout-390 (price changed) |
| `/orders/[id]/pay` | Payment-1440, Payment-States | Payment-390 |
| `/orders/[id]/confirmed` | Confirmed-1440 | Confirmed-390 |
| `/sign-in`, `/register` | SignIn-1440, Register-1440 | SignIn-390, Register-390 |
| `/account/profile` | Profile-1440 | Profile-390 |
| `/account/addresses` | Addresses-1440 | Addresses-390, Address-Form-390 |
| `/account/orders` | Orders-1440 | Orders-390 |
| `/account/orders/[id]` | OrderDetail-1440 | OrderDetail-390 |
| `/agents` (public) | Connect-1440 | Connect-390 |
| `/account/access-tokens` | Tokens-1440, Tokens-Create-1440, Tokens-Created-1440 | Tokens-390, Tokens-Created-390 |
| `/account/agent-checkouts` | AgentCheckouts-1440 | AgentCheckouts-390 |
| `/agent-checkouts/[id]` | Agent-1440, Agent-States | Agent-390, Dark-Agent-390 |
| `/admin` | Admin-Dashboard-1440 | — |
| `/admin/products` | Admin-Products-1440 | Admin-Products-768 |
| `/admin/products/[id]` | Admin-ProductEdit-1440 | — |
| `/admin/variants/[id]/stock` | Admin-Stock-1440 | — |
| `/admin/categories` | Admin-Categories-1440 | — |
| `/admin/orders`, `/admin/orders/[id]` | Admin-Orders-1440, Admin-OrderDetail-1440 | Admin-OrderDetail-768 |
| `/admin/audit-log` | Admin-Audit-1440 | — |

Flows: `Flow-Buy`, `Flow-Agent` and `Flow-Admin` list the screen order for each journey.

## Placeholders to replace

- The connection command (`claude mcp add … https://cartizen.example/api/v1/mcp …`) and the `czat_` token prefix are invented.
- Names, addresses, products, reviews and prices are sample data.
- Images are grey placeholders on `#F5F5F5`.

## Suggested build order

1. Theme, fonts and the base components (from the two component boards).
2. Header, footer, product tile, then Home, Listing, Product.
3. Cart, checkout, payment and its states.
4. Account, then the agent screens.
5. Admin.
