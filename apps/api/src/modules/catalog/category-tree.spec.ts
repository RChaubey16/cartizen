import { describe, expect, it } from '@jest/globals';
import { buildCategoryTree, CategoryIndex, type CategoryRow } from './category-tree.js';

const row = (id: string, parentId: string | null, sortOrder = 0, name = id): CategoryRow => ({
  id,
  parentId,
  name,
  slug: `${id}-slug`,
  description: null,
  sortOrder,
});

const rows = [
  row('bags', null, 1),
  row('apparel', null, 0),
  row('backpacks', 'bags', 0),
  row('wallets', 'bags', 1),
  row('tees', 'apparel', 0),
  row('mini', 'backpacks', 0),
];

describe('buildCategoryTree', () => {
  const tree = buildCategoryTree(
    rows,
    new Map([
      ['backpacks', 3],
      ['mini', 2],
      ['wallets', 1],
    ]),
  );

  it('nests children and orders siblings by sortOrder', () => {
    expect(tree.map((node) => node.id)).toEqual(['apparel', 'bags']);
    expect(tree[1]?.children.map((node) => node.id)).toEqual(['backpacks', 'wallets']);
  });

  it('rolls product counts up from descendants', () => {
    const bags = tree[1];
    expect(bags?.productCount).toBe(6); // 3 backpacks + 2 mini + 1 wallets
    expect(bags?.children[0]?.productCount).toBe(5);
    expect(tree[0]?.productCount).toBe(0);
  });

  it('breaks sortOrder ties by name', () => {
    const tied = buildCategoryTree(
      [row('b', null, 0, 'Zeta'), row('a', null, 0, 'Alpha')],
      new Map(),
    );
    expect(tied.map((node) => node.name)).toEqual(['Alpha', 'Zeta']);
  });

  it('drops rows that are unreachable from a root (cycles)', () => {
    const cyclic = buildCategoryTree([row('x', 'y'), row('y', 'x'), row('root', null)], new Map());
    expect(cyclic.map((node) => node.id)).toEqual(['root']);
  });
});

describe('CategoryIndex', () => {
  const index = new CategoryIndex(buildCategoryTree(rows, new Map()));

  it('finds categories by id or slug', () => {
    expect(index.find('wallets')?.id).toBe('wallets');
    expect(index.find('wallets-slug')?.id).toBe('wallets');
    expect(index.find('nope')).toBeUndefined();
  });

  it('lists a category and all its descendants', () => {
    const bags = index.find('bags');
    expect(bags && index.descendantIds(bags).sort()).toEqual(
      ['backpacks', 'bags', 'mini', 'wallets'].sort(),
    );
  });

  it('builds breadcrumbs from the root', () => {
    expect(index.breadcrumbs('mini').map((crumb) => crumb.id)).toEqual([
      'bags',
      'backpacks',
      'mini',
    ]);
    expect(index.breadcrumbs('unknown')).toEqual([]);
  });
});
