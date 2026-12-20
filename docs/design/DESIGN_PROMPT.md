# Cartizen: design prompt for Claude Design

Paste everything below the line into Claude Design. It is self-contained.

---

Design the complete web app for **Cartizen**, an online shop whose tagline is "Commerce built for
the agent era". People can shop the normal way, or let an AI agent (such as Claude) find products,
fill their cart and prepare a checkout, which the person then reviews and confirms.

The backend is finished. Design only what is described here: the fields and actions listed are the
ones that exist.

## 1. Visual direction

**A clean, confident, product-first look in the spirit of nike.com, set entirely in Inter.**

What to take from that style:

- **Black, white and light grey.** The interface has no accent color; product photography brings the
  color. Functional colors (error, warning, success) appear only where they carry meaning.
- **Photography leads.** Large, edge-to-edge images, product shots on a light grey ground (`#F5F5F5`
  or close), minimal text on top.
- **Big, bold, tight headlines** against small, quiet body text. Strong size contrast instead of
  decoration.
- **Generous white space** and a strict grid with tight gutters between product tiles.
- **Flat surfaces.** No gradients, glass effects or decorative illustration. Shadows only on things
  that float (menus, dialogs, drawers). Product tiles have no border or shadow.
- **Pill buttons:** solid black primary, outlined or light grey secondary. Few of them per screen.
- **Quiet motion:** short fades and slides, an image swap on hover. Respect reduced motion.

Make it Cartizen's own. Don't use Nike's name, logo, swoosh, slogans, photography or proprietary
typefaces, and don't copy its page layouts one to one. The wordmark is simply "Cartizen" set in Inter.

### Typography: Inter only

Use **Inter for everything**: wordmark, headlines, body, buttons, prices, tables, the admin area,
order numbers, SKUs and access tokens. No second typeface and no monospace.

- Headlines: 700–800, tight tracking (about -0.02 to -0.04em), line height about 1.0–1.1.
- Body and interface: 400–500; labels and buttons: 500–600.
- Prices, quantities and tables: tabular figures (`tnum`).
- Tokens and SKUs: Inter with `tnum` and the slashed zero (`zero`), so characters are easy to tell
  apart.
- Give a full type scale for mobile and desktop.

### Tone of the text

Short, direct, sentence case. Headlines may be bold; errors are plain and say what to do next.

## 2. Audiences

1. **Shoppers**, mostly on phones.
2. **People who connect AI agents**, who want to know exactly what the agent may do and to stay in
   control.
3. **Admins**, on desktop, who need density and speed.

## 3. Constraints

- Next.js App Router, Tailwind CSS and shadcn/ui (Radix). Components must be buildable from shadcn/ui
  primitives with a theme, so give tokens as CSS variables that fit shadcn/ui names.
- Mobile first. Show 390, 768 and 1440 px.
- **Light and dark themes.** Dark is near-black with the same restraint; the primary button becomes
  white. Product images keep a light ground that works in both.
- WCAG 2.2 AA: contrast, visible focus, 44 px touch targets on mobile, keyboard use, no meaning by
  color alone.
- Currency is INR in Indian format: `₹2,499.00`, `₹1,24,999.00`. Dates like `19 Dec 2026`.
- Shipping is free for now: show the line as "Free", but leave room for an amount later.
- Text length varies: product names up to 200 characters, and they must wrap or truncate well.

## 4. Data available

Use these fields, and don't invent others.

**Product tile:** name, category, image (may be missing), price range (one price or "From ₹…"), in
stock or not, average rating (may be missing) and review count, featured flag.

**Product page:** the above plus description (plain text), category breadcrumbs, images (some belong to
one variant), options and variants. Options are free-form pairs such as color + size, color only, or
capacity + color. Colors are names without color codes, so design them as image thumbnails or text
chips, not swatches. Each variant has its own price, SKU and availability: `In stock`, `Low stock` (with
the exact number left) or `Out of stock`.

**Reviews:** rating, optional title, text, author name, date; average, count and a 1–5 star
distribution. Sort by newest, highest or lowest. Read only.

**Categories:** two-level tree with name, optional description and product count. No images.

**Example catalogue:** Apparel (men's t-shirts, women's tops, jackets), Footwear (sneakers, boots), Bags
& Travel (backpacks, wallets, duffels), Home & Kitchen (coffee & tea, cookware), Tech Accessories
(headphones, chargers & cables), Outdoor (water bottles, camping). The look must suit all of these, not
only sportswear.

**Order statuses:** Awaiting payment, Paid, Fulfilled, Cancelled, Expired, Refunded. Order numbers look
like `CZ-20261219-7KQ4M2`.

**These features don't exist. Don't design them:** discounts, sale prices, coupons, wishlist, writing
reviews, guest checkout, social login, password reset, email notifications, delivery estimates,
shipment tracking, returns, newsletter, image upload, live chat, an in-app AI assistant, sales
analytics.

## 5. Screens

Paths after "Data" are API endpoints under `/api/v1`.

### Shell

- **Header:** wordmark, categories (with a menu for the second level), search, account, cart with item
  count. Mobile: menu drawer with categories. Shows a small notice when an agent's checkout is waiting
  for confirmation.
- **Footer:** categories, account links, "Connect an AI agent".
- Data: `GET /categories`, `GET /auth/session`, `GET /cart`, `GET /me/agent-checkouts`.

### Storefront

1. **Home:** a bold hero, featured products, categories, newest products, and one section explaining
   shopping with an AI agent. Data: `GET /products?featured=true`, `GET /products?sort=newest`,
   `GET /categories`.
2. **Category / listing:** title, description, subcategories, product grid, result count, pagination.
   Filters: subcategory, minimum and maximum price, in stock only. Sort: newest, price up, price down,
   name. Filter panel on desktop, sheet on mobile, with removable chips for active filters. Data:
   `GET /categories/:category/products`.
3. **Search results:** like the listing, for a query, also sortable by relevance. Includes the search
   field's open state. There are no live suggestions. Data: `GET /products?q=`.
4. **Product page:** image gallery, name, price, rating, option pickers (impossible or sold-out
   combinations visible but marked), availability, quantity (1–10), "Add to cart", description,
   reviews. The price and images follow the chosen variant. On mobile the buy action stays reachable.
   Data: `GET /products/:slug`, `GET /products/:slug/reviews`.

### Cart and checkout

5. **Cart drawer and cart page:** image, name, variant, unit price, quantity, line total, remove;
   subtotal; checkout button. A line may have a problem: _no longer available_ or _not enough stock_;
   it is left out of the subtotal and blocks checkout until fixed. Works without signing in. Data:
   `GET /cart`, `POST /cart/items`, `PATCH` / `DELETE /cart/items/:id`.
6. **Checkout** (signed in): choose or add an address, review items, see subtotal, shipping and total,
   place the order. If a price changed meanwhile, show the new total and ask again. Data:
   `GET` / `POST /me/addresses`, `POST /checkout`.
7. **Payment:** order total, time left to pay (the stock is held for about 30 minutes), and a button
   that opens Razorpay's own payment window (don't design that window). Afterwards a "Confirming your
   payment" state, because our server has to hear from Razorpay first. Data:
   `POST /orders/:id/payment`, then `GET /orders/:id` until it changes.
8. **Order confirmed:** order number, items, address, total, next steps.

### Account (signed in)

9. **Sign in** and **Register** (name, email, password of at least 10 characters). The cart is kept.
   Data: `POST /auth/login`, `POST /auth/register`.
10. **Profile and password:** edit the name; email is read only; change the password. Mention that
    changing it doesn't disconnect AI agents. Data: `GET` / `PATCH /me`, `POST /me/password`.
11. **Addresses:** list with a default, add, edit, delete, make default. Fields: label (optional),
    recipient, phone, line 1, line 2 (optional), city, state, postal code, country. At most 20. Data:
    `/me/addresses`.
12. **Orders:** list with image, number, date, item count, total, status; filter by status;
    pagination. Data: `GET /orders`.
13. **Order detail:** items, totals, address, status history, "Pay now" with the time left and "Cancel
    order" while unpaid. Data: `GET /orders/:id`, `POST /orders/:id/cancel`.

### AI agents

This is what sets Cartizen apart, so give it special care. It must feel calm, precise and trustworthy,
with the same clean look: no robots, sparkles or purple gradients.

14. **Connect an agent** (public page): what agents can and can't do, the three steps (create a token,
    add it to the agent, confirm what it prepares), and a copyable connection command. Browsing works
    without a token.
15. **Access tokens:** list with name, first characters, permissions, status (active, expired,
    revoked), created, last used and expiry dates; revoke with confirmation. At most 20 active.
    **Create dialog:** name, permissions, lifetime (1–365 days, 90 by default). Permissions are "See
    and change your cart", "See the status of your orders", "Prepare a checkout for you to confirm".
    State plainly that an agent can never place an order or see addresses. **After creating:** the
    token is shown once, with copy, a warning, and the connection command. Data:
    `/me/access-tokens`.
16. **Confirm an agent's checkout:** opened from a link the agent gives. Shows which agent (the token's
    name) prepared it and when, the items with images, variants, quantities and prices, the total, and
    how long it stays valid (one hour). The person chooses the address, then **Confirm order** or
    **Reject**. Make clear that nothing has been ordered yet and that payment follows. Data:
    `GET /me/agent-checkouts/:id`, `POST …/confirm`, `POST …/reject`.
    States: waiting; confirmed (link to the order); rejected; expired; replaced by a newer one (link to
    it); **the cart, a price or the stock has changed**, so it can't be confirmed (explain, link to
    the cart, suggest asking the agent again).
17. **Agent checkouts:** the last 20 with agent, total, date and status. Data:
    `GET /me/agent-checkouts`.

### Admin (administrators only)

Same typeface and colors, but denser: sidebar, tables, compact controls. Desktop first, still usable on
a tablet.

18. **Dashboard:** there are no analytics. Show counts (orders to fulfil, awaiting payment, draft and
    active products), the latest orders and the latest audit entries. Data: the totals of
    `GET /admin/orders`, `/admin/products`, and `GET /admin/audit-logs`.
19. **Products:** table with name, status, category, active/total variants, total stock, featured,
    updated; search by name or SKU; filter by status and category. Data: `GET /admin/products`.
20. **Product editor** (create and edit): name, URL slug, description, category, featured; variants
    (SKU, name, attributes, price, active, order, stock); images by https URL with alt text, order and
    optional variant. Status is a separate action: Draft ↔ Active, either → Archived, Archived → Draft.
    Products can't be deleted. Up to 100 variants and 30 images at creation. Data:
    `/admin/products/:id` and its `/status`, `/variants`, `/images`.
21. **Stock:** for a variant, the current quantity, an adjustment form (amount up or down, reason:
    restock, correction, damage, return, other; optional note) and the history (change, quantity
    after, reason, order, who, when). Data: `/admin/variants/:id/inventory-adjustments`.
22. **Categories:** tree with create, edit, move, order, and delete (only when empty). Data:
    `/admin/categories`.
23. **Orders and order detail:** table with number, customer, date, items, total, status; search by
    number or email; filter by status. Detail adds the customer, address and history with who did what.
    Actions: mark a paid order fulfilled, cancel an unpaid one, with an optional reason. Refunds are
    made in Razorpay, so there is no refund button. Data: `/admin/orders`.
24. **Audit log:** action, item, who, when, expandable details; filter by type. Entries made by an AI
    agent are marked. Data: `GET /admin/audit-logs`.

## 6. Key flows

Show each as a connected sequence, on mobile and desktop.

1. **Buy:** home → listing with filters → product → cart drawer → sign in → checkout → payment →
   confirming → order confirmed.
2. **Agent-assisted:** create a token → copy the command → (the agent works elsewhere) → open the
   confirmation link → sign in if needed → review and choose an address → confirm → payment.
3. **Admin:** create a product as a draft → add variants and images → publish → adjust stock.

## 7. States

Design these for every screen they apply to:

- **Loading:** skeletons that match the final layout.
- **Empty:** empty cart, no search results, no orders, no addresses, no tokens, no agent checkouts, no
  reviews, empty admin tables.
- **Errors:** whole page (with retry), one section, form fields, and a toast for failed actions. Also
  404, "administrators only", "too many requests, try again shortly", and "payments are unavailable".
- **Product:** low stock ("Only 3 left"), one variant sold out, all sold out, image missing.
- **Payment:** awaiting payment with the time left, window closed without paying, payment failed (try
  again), still confirming after a while, order expired, paid too late (will be refunded).
- **Signed out:** redirected to sign in and back again.
- **Controls:** default, hover, focus, active, disabled, loading.

## 8. What to deliver

1. **Visual direction:** one page showing the idea on the home and product pages.
2. **Design tokens** for light and dark: color, type scale, spacing, grid, radius, border, shadow,
   motion; as CSS variables that map to a Tailwind and shadcn/ui theme.
3. **Component specs** with variants and states: buttons, inputs, select, checkbox, quantity stepper,
   option picker, product tile, price, rating, availability label, status badge, filter panel, chips,
   pagination, dialog, sheet, drawer, toast, table, empty state, skeleton, header, footer, admin
   sidebar, copyable code field, countdown.
4. **Page layouts** for all 24 screens at 390 and 1440 px, plus 768 px where the layout changes.
5. **The three flows** and the states above.
6. **Short notes** on accessibility, responsive behaviour and motion for the developers.

Start with the visual direction, the tokens, and the home, product and agent confirmation screens. Wait
for feedback, then do the rest in the same style.

## 9. Open questions

Use the default unless I say otherwise.

| Question              | Default                                          |
| --------------------- | ------------------------------------------------ |
| Accent color          | None: black, white and grey                      |
| Wordmark              | "Cartizen", Inter 800, tight tracking, no symbol |
| Default theme         | Follows the device                               |
| Photography           | Neutral placeholder product shots on light grey  |
| Other reference sites | None besides the general feel of nike.com        |
