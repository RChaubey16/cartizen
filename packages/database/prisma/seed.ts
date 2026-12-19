/**
 * Development seed: a deterministic, realistic catalogue.
 *
 * - Replaces all catalogue data (categories, products, variants, images,
 *   inventory, reviews). Users are left alone.
 * - Deterministic: a seeded PRNG gives the same data on every run.
 * - Refuses to run with NODE_ENV=production.
 *
 * Run: pnpm --filter @cartizen/database seed
 */
import { createPrismaClient } from '../src/client.js';
import type { Prisma } from '../src/generated/prisma/client.js';

if (process.env['NODE_ENV'] === 'production') {
  console.error('Refusing to seed with NODE_ENV=production');
  process.exit(1);
}

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

// ─── Deterministic randomness ────────────────────────────────────────────────

/**
 * Creates a small seeded pseudo-random generator (mulberry32), so every seed run
 * produces the same catalogue.
 *
 * @param seed - The starting state.
 * @returns A function returning numbers in [0, 1).
 */
function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const random = mulberry32(20_261_219);
/**
 * Picks a whole number between two bounds using the seeded generator.
 *
 * @param min - The lowest value, inclusive.
 * @param max - The highest value, inclusive.
 * @returns A random integer in [min, max].
 */
const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
/**
 * Picks one item at random using the seeded generator.
 *
 * @param items - A non-empty list to choose from.
 * @returns One of the items.
 */
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
/**
 * Rolls a weighted coin using the seeded generator.
 *
 * @param probability - The chance of true, from 0 to 1.
 * @returns True with the given probability.
 */
const chance = (probability: number) => random() < probability;

// ─── Catalogue definition ────────────────────────────────────────────────────

type VariantScheme =
  | { kind: 'color-size'; colors: string[]; sizes: string[] }
  | { kind: 'color'; colors: string[] }
  | { kind: 'capacity'; capacities: string[]; colors?: string[] };

type Leaf = {
  name: string;
  slug: string;
  description: string;
  /** Price range in whole rupees; converted to paise. */
  priceRupees: [number, number];
  scheme: VariantScheme;
  products: string[];
};

type Root = { name: string; slug: string; description: string; children: Leaf[] };

const APPAREL_SIZES = ['S', 'M', 'L', 'XL'];
const SHOE_SIZES = ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'];

const CATALOGUE: Root[] = [
  {
    name: 'Apparel',
    slug: 'apparel',
    description: 'Everyday clothing made to last.',
    children: [
      {
        name: "Men's T-Shirts",
        slug: 'mens-t-shirts',
        description: 'Soft, breathable cotton tees.',
        priceRupees: [499, 1499],
        scheme: {
          kind: 'color-size',
          colors: ['Black', 'White', 'Navy', 'Olive'],
          sizes: APPAREL_SIZES,
        },
        products: [
          'Essential Crew Tee',
          'Heavyweight Pocket Tee',
          'Organic Cotton V-Neck',
          'Slub Henley',
          'Merino Travel Tee',
          'Striped Breton Tee',
        ],
      },
      {
        name: "Women's Tops",
        slug: 'womens-tops',
        description: 'Relaxed and tailored tops for every day.',
        priceRupees: [699, 2499],
        scheme: {
          kind: 'color-size',
          colors: ['Ivory', 'Black', 'Sage', 'Rust'],
          sizes: APPAREL_SIZES,
        },
        products: [
          'Linen Button-Down',
          'Ribbed Tank',
          'Oversized Poplin Shirt',
          'Boxy Cropped Tee',
          'Wrap Blouse',
          'Cotton Kurta Top',
        ],
      },
      {
        name: 'Jackets & Outerwear',
        slug: 'jackets-outerwear',
        description: 'Layers for wind, rain and cold mornings.',
        priceRupees: [2499, 8999],
        scheme: { kind: 'color-size', colors: ['Black', 'Khaki', 'Navy'], sizes: APPAREL_SIZES },
        products: [
          'Packable Rain Shell',
          'Quilted Overshirt',
          'Denim Trucker Jacket',
          'Lightweight Puffer',
          'Fleece Half-Zip',
          'Waxed Field Jacket',
        ],
      },
    ],
  },
  {
    name: 'Footwear',
    slug: 'footwear',
    description: 'Shoes built for comfort, from city streets to trails.',
    children: [
      {
        name: 'Sneakers',
        slug: 'sneakers',
        description: 'Clean, comfortable everyday sneakers.',
        priceRupees: [2999, 7999],
        scheme: { kind: 'color-size', colors: ['White', 'Black', 'Grey'], sizes: SHOE_SIZES },
        products: [
          'Court Classic Sneaker',
          'Knit Runner',
          'Canvas Low-Top',
          'Retro Trainer',
          'Slip-On Loafer Sneaker',
          'Trail Running Shoe',
        ],
      },
      {
        name: 'Boots',
        slug: 'boots',
        description: 'Durable boots for work, weather and weekends.',
        priceRupees: [4999, 11999],
        scheme: { kind: 'color-size', colors: ['Brown', 'Black'], sizes: SHOE_SIZES },
        products: [
          'Chelsea Boot',
          'Lace-Up Hiking Boot',
          'Suede Desert Boot',
          'Waterproof Work Boot',
          'Leather Chukka',
        ],
      },
    ],
  },
  {
    name: 'Bags & Travel',
    slug: 'bags-travel',
    description: 'Carry everything, comfortably.',
    children: [
      {
        name: 'Backpacks',
        slug: 'backpacks',
        description: 'Backpacks for commuting, school and travel.',
        priceRupees: [1499, 6999],
        scheme: { kind: 'color', colors: ['Black', 'Charcoal', 'Forest Green', 'Sand'] },
        products: [
          'Everyday Backpack',
          'Commuter Laptop Backpack',
          'Rolltop Backpack',
          'Trail Daypack',
          'Mini Backpack',
          'Travel Backpack 40L',
          'Anti-Theft Backpack',
        ],
      },
      {
        name: 'Wallets',
        slug: 'wallets',
        description: 'Slim wallets and card holders.',
        priceRupees: [599, 2999],
        scheme: { kind: 'color', colors: ['Tan', 'Black', 'Brown'] },
        products: [
          'Slim Bifold Wallet',
          'Card Holder',
          'Zip-Around Wallet',
          'RFID Travel Wallet',
          'Passport Holder',
        ],
      },
      {
        name: 'Duffels',
        slug: 'duffels',
        description: 'Weekenders and gym bags.',
        priceRupees: [1999, 7499],
        scheme: { kind: 'capacity', capacities: ['30L', '45L', '60L'], colors: ['Black', 'Olive'] },
        products: ['Weekender Duffel', 'Gym Duffel', 'Waterproof Duffel', 'Canvas Holdall'],
      },
    ],
  },
  {
    name: 'Home & Kitchen',
    slug: 'home-kitchen',
    description: 'Well-made things for the home.',
    children: [
      {
        name: 'Coffee & Tea',
        slug: 'coffee-tea',
        description: 'Brewing gear and drinkware.',
        priceRupees: [349, 3999],
        scheme: { kind: 'color', colors: ['Matte Black', 'Stone', 'Terracotta'] },
        products: [
          'Stoneware Mug',
          'French Press',
          'Pour-Over Dripper',
          'Insulated Tumbler',
          'Ceramic Teapot',
          'Masala Chai Glass Set',
        ],
      },
      {
        name: 'Cookware',
        slug: 'cookware',
        description: 'Pans and pots that last a lifetime.',
        priceRupees: [999, 8999],
        scheme: { kind: 'capacity', capacities: ['20 cm', '24 cm', '28 cm'] },
        products: [
          'Cast Iron Skillet',
          'Stainless Steel Kadai',
          'Non-Stick Frying Pan',
          'Tri-Ply Saucepan',
          'Enamel Dutch Oven',
        ],
      },
    ],
  },
  {
    name: 'Tech Accessories',
    slug: 'tech-accessories',
    description: 'Audio, power and protection for your devices.',
    children: [
      {
        name: 'Headphones',
        slug: 'headphones',
        description: 'Wired and wireless audio.',
        priceRupees: [999, 14999],
        scheme: { kind: 'color', colors: ['Black', 'White', 'Midnight Blue'] },
        products: [
          'Wireless Noise-Cancelling Headphones',
          'True Wireless Earbuds',
          'Sport Neckband Earphones',
          'Studio Monitor Headphones',
          'Kids Volume-Limited Headphones',
        ],
      },
      {
        name: 'Chargers & Cables',
        slug: 'chargers-cables',
        description: 'Fast, reliable power.',
        priceRupees: [299, 3499],
        scheme: { kind: 'color', colors: ['White', 'Black'] },
        products: [
          '65W USB-C Charger',
          'Braided USB-C Cable',
          '10000 mAh Power Bank',
          'Wireless Charging Pad',
          '3-in-1 Charging Stand',
          'Car Charger Dual Port',
        ],
      },
    ],
  },
  {
    name: 'Outdoor',
    slug: 'outdoor',
    description: 'Gear for hikes, camps and long days outside.',
    children: [
      {
        name: 'Water Bottles',
        slug: 'water-bottles',
        description: 'Insulated and lightweight bottles.',
        priceRupees: [499, 2499],
        scheme: {
          kind: 'capacity',
          capacities: ['500 ml', '750 ml', '1 L'],
          colors: ['Steel', 'Teal', 'Black'],
        },
        products: [
          'Insulated Steel Bottle',
          'Collapsible Silicone Bottle',
          'Filter Water Bottle',
          'Glass Bottle with Sleeve',
        ],
      },
      {
        name: 'Camping',
        slug: 'camping',
        description: 'Shelter, light and sleep for the outdoors.',
        priceRupees: [799, 14999],
        scheme: { kind: 'color', colors: ['Orange', 'Green'] },
        products: [
          'Two-Person Dome Tent',
          'Ultralight Sleeping Bag',
          'Rechargeable Headlamp',
          'Camping Lantern',
          'Self-Inflating Sleeping Pad',
          'Packable Camp Chair',
        ],
      },
    ],
  },
];

const DESCRIPTION_DETAILS = [
  'Designed for daily use and built to hold up for years.',
  'Made with responsibly sourced materials.',
  'Thoughtful details that make everyday life easier.',
  'Backed by a one-year warranty.',
  'Easy to care for and quick to clean.',
  'Tested by our team on real commutes, trips and weekends.',
];

const REVIEWERS = [
  'Aarav S.',
  'Priya K.',
  'Rohan M.',
  'Ananya R.',
  'Vikram P.',
  'Meera J.',
  'Arjun T.',
  'Kavya N.',
  'Sam W.',
  'Fatima A.',
  'Daniel O.',
  'Ishita B.',
  'Kabir D.',
  'Neha G.',
];

const REVIEW_TEXT: Record<number, { titles: string[]; bodies: string[] }> = {
  5: {
    titles: ['Love it', 'Exactly what I needed', 'Excellent quality', 'Worth every rupee'],
    bodies: [
      'Great build quality and it looks even better in person.',
      'Using it every day for a month now with no complaints.',
      'Fast delivery and the quality exceeded my expectations.',
    ],
  },
  4: {
    titles: ['Very good', 'Solid choice', 'Happy with it'],
    bodies: [
      'Really good overall. A couple of small things could be better, but I would buy again.',
      'Good value for money. Fits well and feels durable.',
    ],
  },
  3: {
    titles: ['Decent', 'It is okay', 'Average'],
    bodies: [
      'Does the job, but I expected slightly better finishing for the price.',
      'Fine for everyday use. Nothing special.',
    ],
  },
  2: {
    titles: ['Not great', 'Disappointed'],
    bodies: ['The quality did not match the photos.', 'Started showing wear after a few weeks.'],
  },
  1: {
    titles: ['Would not recommend'],
    bodies: ['Arrived damaged and the replacement took too long.'],
  },
};

// ─── Builders ────────────────────────────────────────────────────────────────

/**
 * Turns a seed product name into a URL slug, dropping apostrophes.
 *
 * @param value - The product name.
 * @returns The kebab-case slug.
 */
const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Abbreviates a name for use in a SKU: the first three letters of each word, uppercased.
 *
 * @param value - A product name or option value.
 * @returns The SKU fragment, e.g. "Trail Runner" → "TRARUN".
 */
const skuPart = (value: string) =>
  slugify(value)
    .split('-')
    .map((word) => word.slice(0, 3))
    .join('')
    .toUpperCase();

type VariantInput = { name: string; attributes: Record<string, string>; priceMinor: number };

/**
 * Generates a product's variants from its category's scheme (color and size, color
 * only, or capacity). Prices end in 99 rupees; bigger capacities cost more.
 *
 * @param scheme - Which options the category's products vary by.
 * @param basePriceMinor - The product's base price in paise.
 * @returns The variants to create, with names, attributes and prices.
 */
function buildVariants(scheme: VariantScheme, basePriceMinor: number): VariantInput[] {
  // Prices end in 9 rupees, e.g. ₹1,499.00.
  const price = (rupees: number) => (Math.round(rupees / 100) * 100 - 1) * 100;
  const base = basePriceMinor / 100;

  switch (scheme.kind) {
    case 'color-size': {
      const colors = scheme.colors.slice(0, int(2, scheme.colors.length));
      return colors.flatMap((color) =>
        scheme.sizes.map((size) => ({
          name: `${color} / ${size}`,
          attributes: { color, size },
          priceMinor: price(base),
        })),
      );
    }
    case 'color': {
      const colors = scheme.colors.slice(0, int(1, scheme.colors.length));
      return colors.map((color) => ({
        name: color,
        attributes: { color },
        priceMinor: price(base),
      }));
    }
    case 'capacity': {
      const colors = scheme.colors ?? [undefined];
      return scheme.capacities.flatMap((capacity, index) =>
        colors.map((color): VariantInput => {
          const attributes: Record<string, string> = color ? { capacity, color } : { capacity };
          return {
            name: color ? `${capacity} / ${color}` : capacity,
            attributes,
            // Bigger sizes cost more.
            priceMinor: price(base * (1 + index * 0.25)),
          };
        }),
      );
    }
  }
}

/**
 * Picks a realistic stock level: about 15% sold out, 15% low stock, the rest
 * well stocked.
 *
 * @returns Units in stock.
 */
function stockQuantity(): number {
  const roll = random();
  if (roll < 0.15) return 0; // sold out
  if (roll < 0.3) return int(1, 5); // low stock
  return int(10, 120);
}

/**
 * Picks a product status: mostly ACTIVE, with a few drafts and archived products
 * so the storefront's visibility rules can be seen working.
 *
 * @returns The product's status.
 */
function productStatus(): 'ACTIVE' | 'DRAFT' | 'ARCHIVED' {
  const roll = random();
  if (roll < 0.05) return 'DRAFT';
  if (roll < 0.08) return 'ARCHIVED';
  return 'ACTIVE';
}

/**
 * Generates up to 12 reviews with a realistic rating mix, mostly approved, dated
 * after the product was created.
 *
 * @param productCreatedAt - When the product was created.
 * @returns The reviews to create; sometimes none.
 */
function buildReviews(productCreatedAt: Date): Prisma.ReviewCreateWithoutProductInput[] {
  const count = chance(0.15) ? 0 : int(1, 12);
  return Array.from({ length: count }, () => {
    const rating = pick([5, 5, 5, 4, 4, 4, 4, 3, 3, 2, 1]);
    const text = REVIEW_TEXT[rating] as { titles: string[]; bodies: string[] };
    const status = chance(0.85) ? 'APPROVED' : pick(['PENDING', 'REJECTED'] as const);
    const ageMs = Date.now() - productCreatedAt.getTime();
    return {
      authorName: pick(REVIEWERS),
      rating,
      title: chance(0.8) ? pick(text.titles) : null,
      body: pick(text.bodies),
      status,
      createdAt: new Date(productCreatedAt.getTime() + random() * ageMs),
    };
  });
}

// ─── Seed ────────────────────────────────────────────────────────────────────

/**
 * Replaces the catalogue (categories, products, variants, stock, images, reviews
 * and stock history) with the deterministic seed data, then prints the counts.
 * Users, sessions and audit logs are left alone.
 *
 * @returns Resolves once the data is written and the connection is closed.
 */
async function main(): Promise<void> {
  const db = createPrismaClient({ connectionString: databaseUrl as string });
  const counts = { categories: 0, products: 0, variants: 0, images: 0, reviews: 0 };

  try {
    await db.$transaction([
      // Stock history references variants (ON DELETE RESTRICT), so it goes first.
      db.inventoryAdjustment.deleteMany(),
      db.review.deleteMany(),
      db.inventory.deleteMany(),
      db.productImage.deleteMany(),
      db.productVariant.deleteMany(),
      db.product.deleteMany(),
      db.category.updateMany({ data: { parentId: null } }),
      db.category.deleteMany(),
    ]);

    for (const [rootIndex, root] of CATALOGUE.entries()) {
      const rootCategory = await db.category.create({
        data: {
          name: root.name,
          slug: root.slug,
          description: root.description,
          sortOrder: rootIndex,
        },
      });
      counts.categories++;

      for (const [leafIndex, leaf] of root.children.entries()) {
        const leafCategory = await db.category.create({
          data: {
            name: leaf.name,
            slug: leaf.slug,
            description: leaf.description,
            sortOrder: leafIndex,
            parentId: rootCategory.id,
          },
        });
        counts.categories++;

        for (const productName of leaf.products) {
          const slug = slugify(productName);
          const createdAt = new Date(Date.now() - int(1, 180) * 86_400_000);
          const status = productStatus();
          const isFeatured = status === 'ACTIVE' && counts.products % 9 === 0;
          const basePriceMinor = int(leaf.priceRupees[0], leaf.priceRupees[1]) * 100;
          const variants = buildVariants(leaf.scheme, basePriceMinor);
          const imageCount = int(2, 4);
          const reviews = buildReviews(createdAt);

          await db.product.create({
            data: {
              name: productName,
              slug,
              description: `${productName}: ${leaf.description.toLowerCase()} ${pick(DESCRIPTION_DETAILS)} ${pick(DESCRIPTION_DETAILS)}`,
              status,
              isFeatured,
              createdAt,
              category: { connect: { id: leafCategory.id } },
              images: {
                create: Array.from({ length: imageCount }, (_, index) => ({
                  url: `https://picsum.photos/seed/${slug}-${index + 1}/800/800`,
                  altText: `${productName}, view ${index + 1}`,
                  sortOrder: index,
                })),
              },
              variants: {
                create: variants.map((variant, index) => ({
                  sku: `${skuPart(productName)}-${skuPart(variant.name)}`.slice(0, 40),
                  name: variant.name,
                  attributes: variant.attributes,
                  priceMinor: variant.priceMinor,
                  currency: 'INR',
                  isActive: !chance(0.05),
                  sortOrder: index,
                  inventory: { create: { availableQuantity: stockQuantity() } },
                })),
              },
              reviews: { create: reviews },
            },
          });

          counts.products++;
          counts.variants += variants.length;
          counts.images += imageCount;
          counts.reviews += reviews.length;
        }
      }
    }

    const featured = await db.product.count({ where: { isFeatured: true } });
    console.log(
      `Seeded ${counts.categories} categories, ${counts.products} products, ` +
        `${counts.variants} variants, ${counts.images} images, ${counts.reviews} reviews ` +
        `(${featured} featured).`,
    );
  } finally {
    await db.$disconnect();
  }
}

await main();
