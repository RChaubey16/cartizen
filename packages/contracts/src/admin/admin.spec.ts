import { describe, expect, it } from '@jest/globals';
import { CreateProductRequestSchema, UpdateVariantRequestSchema } from './catalog.js';
import { CreateInventoryAdjustmentRequestSchema } from './inventory.js';

const product = {
  categoryId: '01936b2e-0000-7000-8000-000000000001',
  name: 'Trail Runner',
  variants: [{ sku: 'tr-black-9', name: 'Black / 9', priceMinor: 499_900 }],
};

describe('CreateProductRequestSchema', () => {
  it('applies defaults and normalizes SKUs', () => {
    const parsed = CreateProductRequestSchema.parse(product);
    expect(parsed.description).toBe('');
    expect(parsed.images).toEqual([]);
    expect(parsed.variants[0]).toMatchObject({
      sku: 'TR-BLACK-9',
      currency: 'INR',
      isActive: true,
      initialStock: 0,
      attributes: {},
    });
  });

  it('rejects duplicate SKUs, mixed currencies and unknown image SKUs', () => {
    const result = CreateProductRequestSchema.safeParse({
      ...product,
      variants: [
        { sku: 'A1', name: 'A', priceMinor: 100 },
        { sku: 'a1', name: 'B', priceMinor: 100, currency: 'USD' },
      ],
      images: [{ url: 'https://img.example/a.jpg', variantSku: 'NOPE' }],
    });
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        'duplicate SKU',
        'all variants must share one currency',
        'must match a variant SKU',
      ]),
    );
  });

  it('rejects float or negative prices and non-https images', () => {
    expect(
      CreateProductRequestSchema.safeParse({
        ...product,
        variants: [{ sku: 'A1', name: 'A', priceMinor: 9.99 }],
      }).success,
    ).toBe(false);
    expect(
      CreateProductRequestSchema.safeParse({
        ...product,
        variants: [{ sku: 'A1', name: 'A', priceMinor: -1 }],
      }).success,
    ).toBe(false);
    expect(
      CreateProductRequestSchema.safeParse({
        ...product,
        images: [{ url: 'http://img.example/a.jpg' }],
      }).success,
    ).toBe(false);
  });
});

describe('UpdateVariantRequestSchema', () => {
  it('does not allow changing stock or currency directly', () => {
    expect(UpdateVariantRequestSchema.parse({ name: 'X', stock: 5, currency: 'USD' })).toEqual({
      name: 'X',
    });
  });
});

describe('CreateInventoryAdjustmentRequestSchema', () => {
  it('rejects a zero delta', () => {
    expect(
      CreateInventoryAdjustmentRequestSchema.safeParse({ delta: 0, reason: 'RESTOCK' }).success,
    ).toBe(false);
  });
});
