import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Our type scale has its own names; without this, text-h1 and text-primary would clash.
const merge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['display', 'h1', 'h2', 'h3'] }] } },
});

/**
 * Joins class names, letting later Tailwind classes win over earlier ones.
 *
 * @param classes - Class names, or conditions that produce them.
 * @returns One class string.
 */
export function cn(...classes: ClassValue[]): string {
  return merge(clsx(classes));
}
