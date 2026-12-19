import { randomBytes } from 'node:crypto';

/** Turns a display name into a kebab-case slug, e.g. "Café Crème 2.0" → "cafe-creme-2-0". */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return slug || 'item';
}

/** Appends a short random suffix to make a taken slug unique. */
export function withSuffix(slug: string): string {
  return `${slug.slice(0, 73)}-${randomBytes(3).toString('hex')}`;
}
