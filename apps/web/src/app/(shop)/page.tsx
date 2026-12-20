import type { CategoryNode, ProductSummary } from '@cartizen/contracts';
import { Check, X } from 'lucide-react';
import Link from 'next/link';
import { ProductTile } from '@/components/product/product-tile';
import { Button } from '@/components/ui/button';
import { getCategories, getProducts } from '@/lib/api/server';
import { categoryPath } from '@/lib/categories';
import { count } from '@/lib/format';

const STEPS = [
  {
    title: 'Create a token',
    text: 'Pick what it may do and how long it lasts, from 1 to 365 days.',
  },
  {
    title: 'Add it to your agent',
    text: 'Paste one connection command. Browsing works without a token.',
  },
  {
    title: 'Confirm what it prepares',
    text: 'The agent sends you a link. You check the items, choose an address, confirm, then pay.',
  },
];
const CAN = [
  'See and change your cart',
  'See the status of your orders',
  'Prepare a checkout for you to confirm',
];
const NEVER = ['Place an order', 'See your addresses', 'Pay for anything'];

/**
 * Names the top-level category a product is in.
 *
 * @param categories - The category tree.
 * @param product - The product.
 * @returns E.g. "Footwear" for a sneaker.
 */
function topCategory(categories: CategoryNode[], product: ProductSummary): string {
  return categoryPath(categories, product.category.slug)[0]?.name ?? product.category.name;
}

/**
 * A section heading with a link to more.
 *
 * @param props - The title, and where the link goes.
 * @returns The heading row.
 */
function SectionHeading({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-h2 xl:text-[40px]">{title}</h2>
      <Link href={href} className="shrink-0 font-medium underline underline-offset-4">
        {label}
      </Link>
    </div>
  );
}

/**
 * The opening statement with its two ways to start.
 *
 * @returns The hero.
 */
function Hero() {
  return (
    <section className="relative flex flex-col lg:min-h-[680px] lg:justify-end lg:bg-accent">
      <div aria-hidden className="h-56 bg-accent md:h-80 lg:hidden" />
      <div className="page flex flex-col gap-4 pt-6 lg:gap-6 lg:pb-16">
        <h1 className="max-w-[900px] text-display leading-[0.95] tracking-[-0.045em] md:text-7xl xl:text-8xl xl:leading-[0.92]">
          Shop it yourself. Or send an agent.
        </h1>
        <p className="max-w-[520px] leading-normal lg:text-lg">
          Commerce built for the agent era. Browse the usual way, or let an AI agent fill your cart.
          Nothing is ordered until you confirm it.
        </p>
        <div className="flex flex-wrap gap-2 lg:gap-3">
          <Button asChild>
            <Link href="/search">Shop new arrivals</Link>
          </Button>
          <Button asChild variant="secondary" className="lg:bg-background">
            <Link href="/agents">How agents work</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/**
 * Featured products: a swipeable row on phones, a grid from 768 px.
 *
 * @param props - The products and the category tree.
 * @returns The section.
 */
function Featured({
  products,
  categories,
}: {
  products: ProductSummary[];
  categories: CategoryNode[];
}) {
  return (
    <section className="page flex flex-col gap-4 pt-16 lg:gap-6 lg:pt-24">
      <SectionHeading title="Featured" href="/search?featured=true" label="View all" />
      <div className="relative -mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-4 md:gap-3 md:overflow-visible md:px-0">
        {products.map((product) => (
          <div key={product.id} className="w-[280px] shrink-0 snap-start md:w-auto">
            <ProductTile
              product={product}
              category={topCategory(categories, product)}
              sizes="(min-width: 768px) 25vw, 280px"
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * The top-level categories: rows on phones, large panels from 768 px.
 *
 * @param props - The category tree.
 * @returns The section.
 */
function Categories({ categories }: { categories: CategoryNode[] }) {
  return (
    <section className="page flex flex-col gap-4 pt-16 lg:gap-6 lg:pt-24">
      <h2 className="text-h2 xl:text-[40px]">Shop by category</h2>
      <div className="grid md:grid-cols-2 md:gap-3 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/categories/${category.slug}`}
            className="group flex min-h-16 flex-col justify-between gap-1 border-b py-4 md:min-h-60 md:gap-6 md:border-0 md:bg-secondary md:p-8"
          >
            <span className="text-[22px] leading-none font-extrabold tracking-[-0.04em] underline-offset-4 group-hover:underline md:text-[32px] xl:text-[40px]">
              {category.name}
            </span>
            <span className="flex items-baseline justify-between gap-4 text-sm text-muted-foreground md:text-base">
              <span>{category.children.map((child) => child.name).join(' · ')}</span>
              <span className="num shrink-0 text-sm">
                {count(category.productCount, 'product')}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * What an agent may or may never do.
 *
 * @param props - The heading, the list and its icon.
 * @returns The list.
 */
function Abilities({
  title,
  items,
  icon: Icon,
}: {
  title: string;
  items: string[];
  icon: typeof Check;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col gap-2.5 text-[15px] leading-[1.45] text-[#D4D4D4]">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Explains shopping with an agent. Always dark, in both themes.
 *
 * @returns The section.
 */
function AgentSection() {
  return (
    <section className="dark mt-24 border-y bg-[#111] text-foreground lg:mt-32">
      <div className="page grid gap-x-3 gap-y-12 py-16 lg:grid-cols-12 lg:py-24">
        <div className="flex flex-col items-start gap-5 lg:col-span-5 lg:gap-6">
          <p className="text-sm font-medium text-muted-foreground">Shopping with an AI agent</p>
          <h2 className="text-h1 xl:text-[64px]">
            Your agent does the legwork. You have the final say.
          </h2>
          <p className="leading-normal text-muted-foreground lg:text-lg">
            Give an agent such as Claude a token. It can find products, fill your cart and prepare a
            checkout. You review it here, choose the address, and confirm.
          </p>
          <Button asChild>
            <Link href="/agents">Connect an AI agent</Link>
          </Button>
        </div>
        <div className="flex flex-col gap-8 lg:col-span-6 lg:col-start-7">
          <ol className="border-b border-[#3A3A3A]">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[48px_1fr] gap-4 border-t border-[#3A3A3A] py-6 md:grid-cols-[64px_1fr]"
              >
                <span aria-hidden className="num text-[32px] leading-none font-extrabold">
                  0{index + 1}
                </span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-xl leading-tight font-bold tracking-[-0.02em]">
                    {step.title}
                  </h3>
                  <p className="text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="grid gap-6 sm:grid-cols-2">
            <Abilities title="An agent can" items={CAN} icon={Check} />
            <Abilities title="An agent can never" items={NEVER} icon={X} />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * The home page.
 *
 * @returns The page.
 */
export default async function HomePage() {
  const [featured, newest, categories] = await Promise.all([
    getProducts({ featured: 'true', pageSize: '4' }),
    getProducts({ sort: 'newest', pageSize: '8' }),
    getCategories(),
  ]);
  return (
    <>
      <Hero />
      {featured.items.length > 0 && <Featured products={featured.items} categories={categories} />}
      <Categories categories={categories} />
      <section className="page flex flex-col gap-4 pt-16 lg:gap-6 lg:pt-24">
        <SectionHeading title="Just in" href="/search?sort=newest" label="See all new products" />
        <div className="grid grid-cols-2 gap-x-2 gap-y-8 md:grid-cols-4 md:gap-x-3 md:gap-y-10">
          {newest.items.map((product) => (
            <ProductTile
              key={product.id}
              product={product}
              category={topCategory(categories, product)}
            />
          ))}
        </div>
      </section>
      <AgentSection />
    </>
  );
}
