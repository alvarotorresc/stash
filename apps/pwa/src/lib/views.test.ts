import { describe, expect, it } from 'vitest';
import type { Category, Item } from './service';
import { loadRecent, saveRecent, withRecent } from './recent';
import { byImportance, categoryTree, filterItems, inbox, recentCategories, viewOf } from './views';

const category = (
  id: string,
  name: string,
  order: number,
  parentId: string | null = null,
): Category => ({ id, name, parentId, view: 'list', order });

const categories = [
  category('recetas', 'Recetas', 0),
  category('postres', 'Postres', 0, 'recetas'),
  category('pasta', 'Pasta', 1, 'recetas'),
  category('dev', 'Desarrollo', 1),
  category('casa', 'Casa', 2),
];

let counter = 0;
function item(overrides: Partial<Item> = {}): Item {
  counter += 1;
  return {
    id: `i${counter}`,
    url: `https://example.com/${counter}`,
    title: `Title ${counter}`,
    customTitle: null,
    source: 'web',
    origin: 'example.com',
    type: 'article',
    typeLabel: 'Artículo',
    description: '',
    starred: false,
    categoryId: null,
    note: '',
    read: false,
    savedAt: counter * 1000,
    readAt: null,
    queued: false,
    status: 'ready',
    thumbnail: { tone: 1 },
    ...overrides,
  };
}

describe('inbox', () => {
  it('should list only items without a category, the most recent first', () => {
    const old = item({ id: 'old', savedAt: 1 });
    const recent = item({ id: 'recent', savedAt: 9 });
    const placed = item({ id: 'placed', categoryId: 'casa', savedAt: 20 });

    expect(inbox([old, placed, recent]).map((entry) => entry.id)).toEqual(['recent', 'old']);
  });

  it('should not change the list it receives', () => {
    const items = [item({ savedAt: 1 }), item({ savedAt: 2 })];
    const before = items.map((entry) => entry.id);

    inbox(items);

    expect(items.map((entry) => entry.id)).toEqual(before);
  });
});

describe('categoryTree', () => {
  const items = [
    item({ categoryId: 'postres' }),
    item({ categoryId: 'postres', read: true }),
    item({ categoryId: 'pasta' }),
    item({ categoryId: 'recetas' }),
    item({ categoryId: 'recetas', read: true }),
    item({ categoryId: 'dev', read: true }),
    item({ categoryId: null }),
    item({ categoryId: 'deleted' }),
  ];

  it('should add the subcategories to the count of their category', () => {
    const [recetas] = categoryTree(categories, items);

    expect({ count: recetas?.count, unseen: recetas?.unseen }).toEqual({ count: 5, unseen: 3 });
    expect(recetas?.direct).toEqual({ count: 2, unseen: 1 });
  });

  it('should count each subcategory on its own', () => {
    const [recetas] = categoryTree(categories, items);

    expect(
      recetas?.subcategories.map(({ category: entry, count, unseen }) => [entry.id, count, unseen]),
    ).toEqual([
      ['postres', 2, 1],
      ['pasta', 1, 1],
    ]);
  });

  it('should keep the order of the categories and of each level', () => {
    const shuffled = [...categories].reverse();

    const tree = categoryTree(shuffled, items);

    expect(tree.map((node) => node.category.id)).toEqual(['recetas', 'dev', 'casa']);
    expect(tree[0]?.subcategories.map((sub) => sub.category.id)).toEqual(['postres', 'pasta']);
  });

  it('should show a category with nothing in it with zeros', () => {
    const casa = categoryTree(categories, items).find((node) => node.category.id === 'casa');

    expect([casa?.count, casa?.unseen, casa?.subcategories]).toEqual([0, 0, []]);
  });

  it('should leave out items without a category and items of a deleted one', () => {
    const total = categoryTree(categories, items).reduce((sum, node) => sum + node.count, 0);

    expect(total).toBe(6);
  });

  it('should leave out a subcategory whose category is missing', () => {
    const orphan = category('orphan', 'Orphan', 0, 'gone');

    expect(
      categoryTree([...categories, orphan], items).flatMap((n) => n.subcategories),
    ).toHaveLength(2);
  });
});

describe('byImportance', () => {
  it('should put the important first and then the most recent', () => {
    const list = [
      item({ id: 'plain-new', savedAt: 50 }),
      item({ id: 'star-old', starred: true, savedAt: 10 }),
      item({ id: 'star-new', starred: true, savedAt: 40 }),
      item({ id: 'plain-old', savedAt: 5 }),
    ];

    expect(list.sort(byImportance).map((entry) => entry.id)).toEqual([
      'star-new',
      'star-old',
      'plain-new',
      'plain-old',
    ]);
  });
});

describe('filterItems', () => {
  const items = [
    item({ id: 'a', categoryId: 'postres', savedAt: 10, title: 'Tarta de queso', type: 'reel' }),
    item({ id: 'b', categoryId: 'pasta', savedAt: 20, read: true, starred: true, type: 'reel' }),
    item({ id: 'c', categoryId: 'recetas', savedAt: 30 }),
    item({ id: 'd', categoryId: 'dev', savedAt: 40, note: 'Revisar migración' }),
    item({ id: 'e', categoryId: null, savedAt: 50, description: 'Cuatro huevos y canción' }),
  ];
  const ids = (filter: Parameters<typeof filterItems>[2]) =>
    filterItems(items, categories, filter).map((entry) => entry.id);

  it('should return everything, important first and then the most recent', () => {
    expect(ids({})).toEqual(['b', 'e', 'd', 'c', 'a']);
  });

  it('should include the subcategories when filtering by a category', () => {
    expect(ids({ categoryId: 'recetas' })).toEqual(['b', 'c', 'a']);
  });

  it('should keep one subcategory only', () => {
    expect(ids({ categoryId: 'recetas', subcategoryId: 'postres' })).toEqual(['a']);
    expect(ids({ subcategoryId: 'pasta' })).toEqual(['b']);
  });

  it('should find nothing when the subcategory is not of the category', () => {
    expect(ids({ categoryId: 'dev', subcategoryId: 'postres' })).toEqual([]);
  });

  it('should filter by read state', () => {
    expect(ids({ read: 'unread' })).toEqual(['e', 'd', 'c', 'a']);
    expect(ids({ read: 'read' })).toEqual(['b']);
    expect(ids({ read: 'all' })).toHaveLength(5);
  });

  it('should keep only the important ones when asked, and not filter otherwise', () => {
    expect(ids({ starred: true })).toEqual(['b']);
    expect(ids({ starred: false })).toHaveLength(5);
  });

  it('should filter by type', () => {
    expect(ids({ type: 'reel' })).toEqual(['b', 'a']);
    expect(ids({ type: 'all' })).toHaveLength(5);
  });

  it('should search title, description and note ignoring case and accents', () => {
    expect(ids({ query: 'TARTA' })).toEqual(['a']);
    expect(ids({ query: 'cancion' })).toEqual(['e']);
    expect(ids({ query: 'migracion' })).toEqual(['d']);
  });

  it('should need every word of the search', () => {
    expect(ids({ query: 'tarta queso' })).toEqual(['a']);
    expect(ids({ query: 'tarta migracion' })).toEqual([]);
  });

  it('should combine the filters', () => {
    expect(ids({ categoryId: 'recetas', read: 'unread', type: 'reel' })).toEqual(['a']);
  });

  it('should treat a blank search as no search', () => {
    expect(ids({ query: '   ' })).toHaveLength(5);
  });
});

describe('recentCategories', () => {
  it('should give the most recent first, without repeats, up to the limit', () => {
    const recent = recentCategories(categories, ['pasta', 'dev', 'pasta', 'casa', 'postres'], 3);

    expect(recent.map((entry) => entry.id)).toEqual(['pasta', 'dev', 'casa']);
  });

  it('should skip a category that no longer exists', () => {
    expect(recentCategories(categories, ['gone', 'dev']).map((entry) => entry.id)).toEqual(['dev']);
  });

  it('should be empty without history', () => {
    expect(recentCategories(categories, [])).toEqual([]);
  });
});

describe('viewOf', () => {
  it('should default to the list', () => {
    expect([viewOf(undefined), viewOf({ ...categories[0]!, view: 'photos' })]).toEqual([
      'list',
      'photos',
    ]);
  });
});

describe('recent history on the device', () => {
  const memory = (initial?: string) => {
    let value = initial ?? null;
    return {
      getItem: () => value,
      setItem: (_key: string, next: string) => {
        value = next;
      },
    };
  };

  it('should put the last one first without repeats and cap the length', () => {
    let history: string[] = [];
    for (const id of ['a', 'b', 'c', 'a']) history = withRecent(history, id);
    expect(history).toEqual(['a', 'c', 'b']);
    for (let n = 0; n < 20; n += 1) history = withRecent(history, `x${n}`);
    expect(history).toHaveLength(8);
  });

  it('should save and load the history', () => {
    const storage = memory();
    saveRecent(['b', 'a'], storage);
    expect(loadRecent(storage)).toEqual(['b', 'a']);
  });

  it.each(['not json', '{"a":1}', '[1,"a"]'])('should read %s safely', (stored) => {
    const loaded = loadRecent(memory(stored));
    expect(loaded.every((id) => typeof id === 'string')).toBe(true);
  });

  it('should not fail when the browser refuses to save', () => {
    expect(() =>
      saveRecent(['a'], {
        setItem: () => {
          throw new Error('full');
        },
      }),
    ).not.toThrow();
  });
});
