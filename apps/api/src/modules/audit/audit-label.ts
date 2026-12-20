/**
 * Names a variant the way people recognise it in the audit log.
 *
 * @param productName - The product's name.
 * @param variantName - The variant's name.
 * @param sku - The variant's SKU.
 * @returns E.g. "Trail Runner · Chalk / 9 (TR-CH-9)".
 */
export function variantLabel(productName: string, variantName: string, sku: string): string {
  return `${productName} · ${variantName} (${sku})`;
}
