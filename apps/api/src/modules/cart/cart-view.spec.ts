import { describe, expect, it } from '@jest/globals';
import type { VariantSnapshot } from '../catalog/product.service.js';
import { buildCartView } from './cart-view.js';

const snapshot = (id: string, overrides: Partial<VariantSnapshot> = {}): VariantSnapshot => ({
  variantId: id,
  productId: `p-${id}`,
  productSlug: `product-${id}`,
  productName: `Product ${id}`,
  variantName: `Variant ${id}`,
  sku: `SKU-${id}`,
  attributes: {},
  priceMinor: 10_000,
  currency: 'INR',
  image: null,
  purchasable: true,
  ...overrides,
});

describe('buildCartView', () => {
  it('returns an empty cart', () => {
    expect(buildCartView(null, [], new Map(), new Map())).toEqual({
      id: null,
      items: [],
      itemCount: 0,
      subtotal: null,
      checkoutReady: false,
    });
  });

  it('computes line and cart totals from live prices', () => {
    const cart = buildCartView(
      'c1',
      [
        { id: 'l1', variantId: 'a', quantity: 2 },
        { id: 'l2', variantId: 'b', quantity: 1 },
      ],
      new Map([
        ['a', snapshot('a', { priceMinor: 149_900 })],
        ['b', snapshot('b', { priceMinor: 9_900 })],
      ]),
      new Map([
        ['a', 20],
        ['b', 3],
      ]),
    );
    expect(cart.items.map((item) => item.lineTotal.amount)).toEqual([299_800, 9_900]);
    expect(cart.subtotal).toEqual({ amount: 309_700, currency: 'INR' });
    expect(cart.itemCount).toBe(3);
    expect(cart.checkoutReady).toBe(true);
    expect(cart.items[1]).toMatchObject({ availability: 'LOW_STOCK', quantityRemaining: 3 });
  });

  it('flags lines that are no longer for sale or short on stock and leaves them out of totals', () => {
    const cart = buildCartView(
      'c1',
      [
        { id: 'l1', variantId: 'ok', quantity: 1 },
        { id: 'l2', variantId: 'gone', quantity: 1 },
        { id: 'l3', variantId: 'short', quantity: 4 },
      ],
      new Map([
        ['ok', snapshot('ok')],
        ['gone', snapshot('gone', { purchasable: false })],
        ['short', snapshot('short')],
      ]),
      new Map([
        ['ok', 10],
        ['gone', 10],
        ['short', 2],
      ]),
    );
    expect(cart.items.map((item) => item.issue)).toEqual([
      null,
      'UNAVAILABLE',
      'INSUFFICIENT_STOCK',
    ]);
    expect(cart.items[1]?.availability).toBe('OUT_OF_STOCK');
    expect(cart.subtotal).toEqual({ amount: 10_000, currency: 'INR' });
    expect(cart.itemCount).toBe(1);
    expect(cart.checkoutReady).toBe(false);
  });

  it('treats a variant with no stock row as out of stock', () => {
    const cart = buildCartView(
      'c1',
      [{ id: 'l1', variantId: 'a', quantity: 1 }],
      new Map([['a', snapshot('a')]]),
      new Map(),
    );
    expect(cart.items[0]?.issue).toBe('INSUFFICIENT_STOCK');
    expect(cart.subtotal).toBeNull();
  });

  it('skips lines whose variant no longer exists', () => {
    const cart = buildCartView(
      'c1',
      [{ id: 'l1', variantId: 'deleted', quantity: 1 }],
      new Map(),
      new Map(),
    );
    expect(cart.items).toEqual([]);
    expect(cart.checkoutReady).toBe(false);
  });
});
