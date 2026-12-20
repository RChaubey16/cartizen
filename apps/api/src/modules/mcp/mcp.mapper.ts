import type {
  Cart,
  CategoryNode,
  GetOrderStatusOutput,
  GetProductDetailsOutput,
  GetProductReviewsOutput,
  McpCart,
  McpCategory,
  McpMoney,
  McpProductSummary,
  Money,
  Order,
  ProductDetail,
  ProductSummary,
  ReviewListResponse,
} from '@cartizen/contracts';
import {
  MCP_MAX_DESCRIPTION_LENGTH,
  MCP_MAX_IMAGES,
  MCP_MAX_REVIEW_LENGTH,
  MCP_MAX_VARIANTS,
} from '@cartizen/contracts';

/**
 * Characters that are invisible to people but not to a model, and so can hide
 * instructions: control characters (except tab and newline), bidirectional
 * overrides and Unicode "tag" characters. Zero-width joiners stay, because Indic
 * scripts and emoji need them.
 */
const HIDDEN_CHARACTERS =
  // eslint-disable-next-line no-control-regex -- removing control characters is the point
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;

/**
 * Cleans stored text before it is shown to an agent by removing invisible characters.
 * This does not make the text trustworthy; it only stops hidden content.
 *
 * @param text - Text written by a seller or customer.
 * @returns The text without hidden characters.
 */
export function cleanText(text: string): string {
  return text.replace(HIDDEN_CHARACTERS, '');
}

/**
 * Cleans text and cuts it to a maximum length, without splitting an emoji or other
 * surrogate pair.
 *
 * @param text - Text written by a seller or customer.
 * @param maxLength - The most characters to keep.
 * @returns The text, and whether anything was cut off.
 */
export function limitText(text: string, maxLength: number): { text: string; truncated: boolean } {
  const clean = cleanText(text);
  if (clean.length <= maxLength) return { text: clean, truncated: false };
  return {
    text: clean.slice(0, maxLength - 1).replace(/[\uD800-\uDBFF]$/, '') + '…',
    truncated: true,
  };
}

/**
 * Adds a formatted amount to money, so agents don't have to convert minor units.
 * Uses the currency's own number of decimals.
 *
 * @param money - The amount in integer minor units, with its currency.
 * @returns The same money with a `display` string such as "₹2,499.00".
 */
export function toMcpMoney({ amount, currency }: Money): McpMoney {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  const decimals = format.resolvedOptions().maximumFractionDigits ?? 2;
  return { amount, currency, display: format.format(amount / 10 ** decimals) };
}

/**
 * Maps a product card to its agent-facing form, field by field, so new REST fields are
 * never exposed by accident.
 *
 * @param product - The product as returned by the catalogue service.
 * @returns The compact product.
 */
export function toMcpProductSummary(product: ProductSummary | ProductDetail): McpProductSummary {
  const { category, priceRange, rating } = product;
  return {
    id: product.id,
    slug: product.slug,
    name: cleanText(product.name),
    category: { id: category.id, slug: category.slug, name: category.name },
    priceRange: { min: toMcpMoney(priceRange.min), max: toMcpMoney(priceRange.max) },
    inStock: product.inStock,
    rating: { average: rating.average, count: rating.count },
  };
}

/**
 * Maps product details to their agent-facing form, cutting long descriptions and
 * very long variant and image lists.
 *
 * @param product - The product as returned by the catalogue service.
 * @returns The product with its variants.
 */
export function toMcpProductDetails(product: ProductDetail): GetProductDetailsOutput {
  const description = limitText(product.description, MCP_MAX_DESCRIPTION_LENGTH);
  return {
    ...toMcpProductSummary(product),
    description: description.text,
    descriptionTruncated: description.truncated,
    categoryPath: product.breadcrumbs.map(({ id, slug, name }) => ({ id, slug, name })),
    imageUrls: product.images.slice(0, MCP_MAX_IMAGES).map((image) => image.url),
    options: product.options.map(({ name, values }) => ({ name, values })),
    variants: product.variants.slice(0, MCP_MAX_VARIANTS).map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: cleanText(variant.name),
      attributes: variant.attributes,
      price: toMcpMoney(variant.price),
      availability: variant.availability,
      quantityRemaining: variant.quantityRemaining,
    })),
    variantCount: product.variants.length,
  };
}

/**
 * Flattens the category tree into a list, each parent before its children. A flat list
 * with paths is shorter and easier for a model to use than nested objects.
 *
 * @param nodes - The categories at this level.
 * @param parent - The already-mapped parent, when there is one.
 * @returns Every category in the tree.
 */
export function flattenCategories(
  nodes: readonly CategoryNode[],
  parent: McpCategory | null = null,
): McpCategory[] {
  return nodes.flatMap((node) => {
    const name = cleanText(node.name);
    const category: McpCategory = {
      id: node.id,
      slug: node.slug,
      name,
      parentId: parent?.id ?? null,
      path: parent ? `${parent.path} > ${name}` : name,
      productCount: node.productCount,
    };
    return [category, ...flattenCategories(node.children, category)];
  });
}

/**
 * Maps a page of reviews to its agent-facing form, cutting long review bodies.
 *
 * @param reviews - The page as returned by the catalogue service.
 * @returns The reviews with their rating summary.
 */
export function toMcpReviews(reviews: ReviewListResponse): GetProductReviewsOutput {
  const { summary, page, pageSize, total } = reviews;
  return {
    summary: {
      average: summary.average,
      count: summary.count,
      distribution: summary.distribution,
    },
    items: reviews.items.map((review) => {
      const body = limitText(review.body, MCP_MAX_REVIEW_LENGTH);
      return {
        id: review.id,
        rating: review.rating,
        title: review.title === null ? null : cleanText(review.title),
        body: body.text,
        bodyTruncated: body.truncated,
        authorName: cleanText(review.authorName),
        createdAt: review.createdAt,
      };
    }),
    page,
    pageSize,
    total,
  };
}

/**
 * Maps a cart to its agent-facing form.
 *
 * @param cart - The cart as returned by the cart service.
 * @returns The cart with formatted prices.
 */
export function toMcpCart(cart: Cart): McpCart {
  return {
    id: cart.id,
    items: cart.items.map((item) => ({
      itemId: item.id,
      variantId: item.variantId,
      productSlug: item.productSlug,
      productName: cleanText(item.productName),
      variantName: cleanText(item.variantName),
      sku: item.sku,
      attributes: item.attributes,
      quantity: item.quantity,
      unitPrice: toMcpMoney(item.unitPrice),
      lineTotal: toMcpMoney(item.lineTotal),
      availability: item.availability,
      issue: item.issue,
    })),
    itemCount: cart.itemCount,
    subtotal: cart.subtotal && toMcpMoney(cart.subtotal),
    checkoutReady: cart.checkoutReady,
  };
}

/**
 * Maps an order to what an agent may know about it. Leaves out the delivery address,
 * phone number and internal ids.
 *
 * @param order - The order as returned by the order service.
 * @returns The order's status, total and items.
 */
export function toMcpOrderStatus(order: Order): NonNullable<GetOrderStatusOutput['order']> {
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    total: toMcpMoney(order.total),
    items: order.items.map((item) => ({
      productName: cleanText(item.productName),
      variantName: cleanText(item.variantName),
      sku: item.sku,
      quantity: item.quantity,
    })),
    placedAt: order.placedAt,
    paymentDueBy: order.expiresAt,
  };
}
