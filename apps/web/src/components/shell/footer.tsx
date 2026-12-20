import Link from 'next/link';
import { FooterSwitch } from './footer-switch';
import { loadNavCategories } from './header';

const ACCOUNT = [
  { href: '/account/orders', label: 'Orders' },
  { href: '/account/addresses', label: 'Addresses' },
  { href: '/account/profile', label: 'Profile' },
];
const AGENTS = [
  { href: '/agents', label: 'Connect an AI agent' },
  { href: '/account/access-tokens', label: 'Access tokens' },
  { href: '/account/agent-checkouts', label: 'Agent checkouts' },
];

/**
 * One column of footer links.
 *
 * @param props - The heading and links.
 * @returns The navigation block.
 */
function FooterLinks({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <nav aria-label={title} className="flex flex-col gap-1 text-[15px] lg:gap-0.5">
      <span className="font-semibold">{title}</span>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="flex min-h-11 items-center text-muted-foreground hover:text-foreground lg:min-h-8"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The footer of every shop page: full on the home page, a single row elsewhere.
 *
 * @returns The footer.
 */
export async function Footer() {
  const categories = await loadNavCategories();
  return (
    <FooterSwitch>
      <footer className="page flex flex-col gap-12 pt-16 pb-10 lg:gap-16">
        <div className="grid gap-x-3 gap-y-10 md:grid-cols-12">
          <div className="flex flex-col gap-3 md:col-span-12 lg:col-span-4">
            <span className="text-[28px] leading-none font-extrabold tracking-[-0.045em]">
              Cartizen
            </span>
            <span className="text-[15px] text-muted-foreground">
              Commerce built for the agent era.
            </span>
          </div>
          <div className="md:col-span-4 lg:col-span-3">
            <FooterLinks
              title="Shop"
              links={categories.map(({ slug, name }) => ({
                href: `/categories/${slug}`,
                label: name,
              }))}
            />
          </div>
          <div className="md:col-span-4 lg:col-span-2">
            <FooterLinks title="Account" links={ACCOUNT} />
          </div>
          <div className="md:col-span-4 lg:col-span-3">
            <FooterLinks title="AI agents" links={AGENTS} />
          </div>
        </div>
        <div className="border-t pt-6 text-[13px] text-muted-foreground">
          © 2026 Cartizen · Prices in INR
        </div>
      </footer>
    </FooterSwitch>
  );
}
