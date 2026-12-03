import { describe, expect, it } from 'vitest';
import {
  customTitle,
  detectItemType,
  detectSource,
  httpUrl,
  itemTitle,
  noteText,
  type Category,
} from './model';
import { byStarred, foldText, isUnclassified, searchItems, type ItemView } from './search';

let counter = 0;

function view(overrides: Partial<ItemView> = {}): ItemView {
  counter += 1;
  return {
    id: `item-${counter}`,
    url: `https://example.com/${counter}`,
    source: 'web',
    type: 'article',
    preview: null,
    content: null,
    thumbnail: null,
    categoryId: null,
    customTitle: null,
    note: '',
    starred: false,
    read: false,
    readAt: null,
    savedAt: counter,
    updatedAt: counter,
    title: `https://example.com/${counter}`,
    category: null,
    queued: false,
    ...overrides,
  };
}

const category: Category = {
  id: 'c1',
  name: 'Cocina',
  parentId: null,
  view: 'list',
  order: 0,
  createdAt: 0,
  updatedAt: 0,
};

describe('isUnclassified', () => {
  it.each<[string, Partial<ItemView>, boolean]>([
    ['no category', {}, true],
    ['a category', { category, categoryId: 'c1' }, false],
    ['a star and no category', { starred: true }, true],
    ['a star and a category', { starred: true, category, categoryId: 'c1' }, false],
  ])('should tell whether an item with %s is in the inbox', (_name, overrides, expected) => {
    expect(isUnclassified(view(overrides))).toBe(expected);
  });
});

describe('searchItems', () => {
  const soup = view({
    title: 'Sopa de miso',
    category,
    categoryId: 'c1',
    note: 'Etiquetas: cena, rápido',
    starred: true,
    type: 'post',
    source: 'reddit',
    content: {
      kind: 'post',
      text: 'Una receta larga. '.repeat(10) + 'Lleva una canción de fondo y mucho jengibre fresco.',
    },
  });
  const read = view({ title: 'Artículo leído', read: true, readAt: 5, source: 'x', type: 'post' });
  const plain = view({ title: 'Otra cosa' });
  const items = [soup, read, plain];

  it('should return everything, starred first and then newest first, without filters', () => {
    expect(searchItems(items).map(({ item }) => item.id)).toEqual([soup.id, plain.id, read.id]);
  });

  it.each<[string, Parameters<typeof searchItems>[1], string[]]>([
    ['read', { read: true }, [read.id]],
    ['unread', { read: false }, [soup.id, plain.id]],
    ['starred', { starred: true }, [soup.id]],
    ['not starred', { starred: false }, [plain.id, read.id]],
    ['type', { type: 'post' }, [soup.id, read.id]],
    ['source', { source: 'reddit' }, [soup.id]],
    ['category', { categoryId: 'c1' }, [soup.id]],
    ['the inbox as a null category', { categoryId: null }, [plain.id, read.id]],
    ['the inbox', { unclassified: true }, [plain.id, read.id]],
    ['read and starred together', { read: true, starred: true }, []],
    [
      'all',
      { read: 'all', starred: 'all', type: 'all', source: 'all', categoryId: 'all' },
      [soup.id, plain.id, read.id],
    ],
  ])('should filter by %s', (_name, filters, expected) => {
    expect(searchItems(items, filters).map(({ item }) => item.id)).toEqual(expected);
  });

  it('should match ignoring case and accents', () => {
    expect(searchItems(items, { query: 'ARTICULO LEIDO' }).map(({ item }) => item.id)).toEqual([
      read.id,
    ]);
  });

  it('should find a word only in the content and give a snippet around it', () => {
    const [result] = searchItems(items, { query: 'cancion' });

    expect({
      id: result?.item.id,
      snippet: result?.snippet?.includes('canción de fondo'),
      ellipsis: result?.snippet?.startsWith('…'),
    }).toEqual({ id: soup.id, snippet: true, ellipsis: true });
  });

  it('should not give a snippet when the title matches', () => {
    expect(searchItems(items, { query: 'sopa' })[0]?.snippet).toBeUndefined();
  });

  it('should need every word of the query', () => {
    expect(searchItems(items, { query: 'sopa jengibre' }).length).toBe(1);
    expect(searchItems(items, { query: 'sopa pizza' }).length).toBe(0);
  });

  it('should find words in the note', () => {
    expect(searchItems(items, { query: 'rapido' }).map(({ item }) => item.id)).toEqual([soup.id]);
  });
});

describe('byStarred', () => {
  it('should put starred first and newest first within each group', () => {
    const make = (starred: boolean, savedAt: number) => view({ starred, savedAt });
    const list = [make(false, 9), make(true, 1), make(false, 3), make(true, 5)];

    expect(list.sort(byStarred).map(({ starred, savedAt }) => `${starred}:${savedAt}`)).toEqual([
      'true:5',
      'true:1',
      'false:9',
      'false:3',
    ]);
  });
});

describe('model helpers', () => {
  it('should fold text', () => {
    expect(foldText('Ñandú CANCIÓN')).toBe('nandu cancion');
  });

  it.each([
    ['https://x.com/a/status/1', 'x'],
    ['https://twitter.com/a', 'x'],
    ['https://www.reddit.com/r/a', 'reddit'],
    ['https://old.reddit.com/r/a', 'reddit'],
    ['https://www.instagram.com/p/1', 'instagram'],
    ['https://www.tiktok.com/@a/video/1', 'tiktok'],
    ['https://vm.tiktok.com/ZMabc/', 'tiktok'],
    ['https://nottiktok.com/@a/video/1', 'web'],
    ['https://blog.example.com', 'web'],
  ])('should detect the source of %s', (url, source) => {
    expect(detectSource(url)).toBe(source);
  });

  it('should normalise URLs and refuse other schemes or very long ones', () => {
    expect(httpUrl('  https://Example.com/a b ')).toBe('https://example.com/a%20b');
    expect(() => httpUrl('ftp://example.com')).toThrow();
    expect(() => httpUrl('not a url')).toThrow();
    expect(() => httpUrl(`https://example.com/${'a'.repeat(2100)}`)).toThrow();
  });

  it('should clean a custom title and treat an empty one as none', () => {
    expect([customTitle('  Mi   título '), customTitle('   '), customTitle(null)]).toEqual([
      'Mi título',
      null,
      null,
    ]);
  });

  it('should keep a note as written apart from line endings', () => {
    expect(noteText('uno\r\ndos\r  tres ')).toBe('uno\ndos\n  tres ');
  });

  it('should show the custom title, then the preview title, then the URL', () => {
    const blank = {
      title: '  ',
      description: null,
      siteName: null,
      author: null,
      imageUrl: null,
      publishedAt: null,
    };
    expect([
      itemTitle({ url: 'https://a.test', customTitle: null, preview: null }),
      itemTitle({ url: 'https://a.test', customTitle: null, preview: blank }),
      itemTitle({ url: 'https://a.test', customTitle: null, preview: { ...blank, title: 'Page' } }),
      itemTitle({
        url: 'https://a.test',
        customTitle: 'Mine',
        preview: { ...blank, title: 'Page' },
      }),
    ]).toEqual(['https://a.test', 'https://a.test', 'Page', 'Mine']);
  });

  it.each([
    ['instagram', 'https://www.instagram.com/reel/C1/', 'reel'],
    ['instagram', 'https://www.instagram.com/reels/C1/', 'reel'],
    ['instagram', 'https://www.instagram.com/p/C1/', 'post'],
    ['instagram', 'https://www.instagram.com/ana/', 'post'],
    ['instagram', 'https://www.instagram.com/tv/C1/', 'video'],
    ['tiktok', 'https://vm.tiktok.com/ZM1/', 'video'],
    ['x', 'https://x.com/a/status/1', 'post'],
    ['reddit', 'https://www.reddit.com/r/a/comments/1', 'post'],
    ['web', 'https://www.youtube.com/watch?v=1', 'video'],
    ['web', 'https://m.youtube.com/watch?v=1', 'video'],
    ['web', 'https://vimeo.com/1', 'video'],
    ['web', 'https://notyoutube.com/a', 'article'],
    ['web', 'https://blog.example.com/a', 'article'],
  ] as const)('should work out that a %s link %s is a %s', (source, url, type) => {
    expect(detectItemType(source, url)).toBe(type);
  });
});
