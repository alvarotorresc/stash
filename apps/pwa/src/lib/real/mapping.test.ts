import type { ItemView } from '@stash/core/sync';
import { describe, expect, it } from 'vitest';
import {
  MAX_CARD_DESCRIPTION,
  MAX_SUMMARY,
  cardDescription,
  originOf,
  safeHref,
  summaryOf,
  toCategory,
  toDetail,
  toItem,
  toneOf,
} from './mapping';

function view(overrides: Partial<ItemView> = {}): ItemView {
  return {
    id: 'item-1',
    url: 'https://www.blog.example.com/despensa',
    source: 'web',
    preview: null,
    content: null,
    thumbnail: null,
    type: 'article',
    categoryId: null,
    customTitle: null,
    note: '',
    starred: false,
    read: false,
    readAt: null,
    savedAt: 1,
    updatedAt: 1,
    title: 'https://www.blog.example.com/despensa',
    category: null,
    queued: false,
    ...overrides,
  };
}

const preview = (fields: Partial<NonNullable<ItemView['preview']>> = {}) => ({
  title: null,
  description: null,
  siteName: null,
  author: null,
  imageUrl: null,
  publishedAt: null,
  ...fields,
});

describe('originOf', () => {
  it.each([
    ['web', 'https://www.blog.example.com/a', 'blog.example.com'],
    ['reddit', 'https://www.reddit.com/r/askspain/comments/abc/x/', 'r/askspain'],
    ['reddit', 'https://redd.it/abc', 'redd.it'],
    ['x', 'https://x.com/ana/status/1', '@ana'],
    ['x', 'https://x.com/i/web/status/1', 'x.com'],
    ['instagram', 'https://www.instagram.com/p/abc/', 'instagram.com'],
    ['tiktok', 'https://www.tiktok.com/@ana/video/1', '@ana'],
    ['tiktok', 'https://vm.tiktok.com/ZMabc/', 'vm.tiktok.com'],
    ['tiktok', 'https://www.tiktok.com/@/video/1', 'tiktok.com'],
  ] as const)('should name the origin of a %s link', (source, url, origin) => {
    expect(originOf({ source, url })).toBe(origin);
  });
});

describe('toItem', () => {
  it('should carry when it was read, null if it never was', () => {
    expect([toItem(view()).readAt, toItem(view({ read: true, readAt: 5000 })).readAt]).toEqual([
      null,
      5000,
    ]);
  });

  it('should show the image when there is one and the tone when there is not', () => {
    expect([
      toItem(view(), 'blob:x').thumbnail.src,
      toItem(view()).thumbnail.src,
      toItem(view()).thumbnail.tone,
    ]).toEqual(['blob:x', undefined, toneOf('item-1')]);
  });
});

describe('safeHref', () => {
  it('should only let http(s) links become an href', () => {
    expect({
      web: safeHref('https://example.com/a'),
      script: safeHref('javascript:alert(1)'),
      broken: safeHref('not a url'),
      origin: originOf({ source: 'web', url: 'javascript:alert(1)' }),
      item: toItem(view({ url: 'javascript:alert(1)' })).url,
    }).toEqual({
      web: 'https://example.com/a',
      script: 'about:blank',
      broken: 'about:blank',
      origin: '',
      item: 'about:blank',
    });
  });
});

describe('toItem', () => {
  it('should carry the type, the star and the note, and keep the placeholder tone stable', () => {
    const item = toItem(
      view({
        categoryId: 'c1',
        category: {
          id: 'c1',
          name: 'Recetas',
          parentId: null,
          view: 'list',
          order: 0,
          createdAt: 1,
          updatedAt: 1,
        },
        starred: true,
        type: 'reel',
        note: 'Con ajo',
        title: 'Mi título',
      }),
    );

    expect({
      title: item.title,
      type: item.type,
      starred: item.starred,
      note: item.note,
      categoryId: item.categoryId,
      tone: item.thumbnail.tone === toneOf('item-1'),
      src: item.thumbnail.src,
    }).toEqual({
      title: 'Mi título',
      type: 'reel',
      starred: true,
      note: 'Con ajo',
      categoryId: 'c1',
      tone: true,
      src: undefined,
    });
  });

  it('should show a decrypted thumbnail by its blob URL', () => {
    expect(toItem(view(), 'blob:stash/1').thumbnail.src).toBe('blob:stash/1');
  });

  it('should give tones from 1 to 4', () => {
    const tones = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(toneOf));

    expect([...tones].every((tone) => tone >= 1 && tone <= 4)).toBe(true);
  });
});

describe('card and detail data', () => {
  const text = (value: string, kind: 'article' | 'post' | 'tweet' | 'none' = 'article') => ({
    kind,
    text: value,
  });

  it('should show the title, the Spanish type and the short description', () => {
    const item = toItem(
      view({
        type: 'reel',
        title: 'Flan',
        customTitle: 'Mi flan',
        preview: preview({ description: 'Cuatro huevos.\n\nY leche.' }),
      }),
    );

    expect({
      title: item.title,
      custom: item.customTitle,
      label: item.typeLabel,
      description: item.description,
    }).toEqual({
      title: 'Flan',
      custom: 'Mi flan',
      label: 'Reel',
      description: 'Cuatro huevos. Y leche.',
    });
  });

  it.each([
    ['reel', 'Reel'],
    ['video', 'Vídeo'],
    ['post', 'Post'],
    ['article', 'Artículo'],
  ] as const)('should label a %s as %s', (type, label) => {
    expect(toItem(view({ type })).typeLabel).toBe(label);
  });

  it('should cut the description of the card, and not the summary', () => {
    const long = `${'palabra '.repeat(100)}final`;
    const detail = toDetail(view({ preview: preview({ description: long }) }));

    expect(detail.description.length).toBeLessThanOrEqual(MAX_CARD_DESCRIPTION);
    expect(detail.description.endsWith('…')).toBe(true);
    expect(detail.summary.endsWith('final')).toBe(true);
  });

  it('should leave the description empty when the link says nothing', () => {
    expect([cardDescription(null), cardDescription(undefined), cardDescription('  \n ')]).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('should keep the line breaks of a caption in the summary', () => {
    const caption = 'Flan\n\nIngredientes:\n- 4 huevos\n- leche';

    expect(
      summaryOf({ content: text('', 'none'), preview: preview({ description: caption }) }),
    ).toBe(caption);
  });

  it('should prefer the extracted text and fall back to the description', () => {
    expect(
      summaryOf({
        content: text('El texto del artículo.\n\nSegundo párrafo.'),
        preview: preview({ description: 'Entradilla' }),
      }),
    ).toBe('El texto del artículo.\n\nSegundo párrafo.');
    expect(summaryOf({ content: null, preview: preview({ description: 'Entradilla' }) })).toBe(
      'Entradilla',
    );
    expect(summaryOf({ content: null, preview: null })).toBe('');
  });

  it('should cut the summary of a long article at the limit', () => {
    const summary = summaryOf({ content: text('a'.repeat(MAX_SUMMARY * 3)), preview: null });

    expect(summary).toHaveLength(MAX_SUMMARY);
    expect(summary.endsWith('…')).toBe(true);
  });

  it('should not split an emoji when cutting', () => {
    const summary = summaryOf({
      content: text(`${'a'.repeat(MAX_SUMMARY - 2)}😀😀`),
      preview: null,
    });

    expect(() => encodeURIComponent(summary)).not.toThrow();
  });

  it('should keep markup in the summary as plain text', () => {
    expect(summaryOf({ content: text('<img src=x onerror=alert(1)>'), preview: null })).toBe(
      '<img src=x onerror=alert(1)>',
    );
  });

  it('should tell ready, queued and unreadable apart', () => {
    expect({
      queued: toItem(view({ queued: true })).status,
      notRead: toItem(view()).status,
      empty: toItem(view({ preview: preview() })).status,
      titled: toItem(view({ preview: preview({ title: 'Algo' }) })).status,
      text: toItem(view({ preview: preview(), content: text('Hola') })).status,
    }).toEqual({
      queued: 'queued',
      notRead: 'ready',
      empty: 'unreadable',
      titled: 'ready',
      text: 'ready',
    });
  });

  it('should read a category that no longer exists as the inbox', () => {
    expect(toItem(view({ categoryId: 'gone', category: null })).categoryId).toBeNull();
  });

  it('should keep the detail and the list copy together', () => {
    const detail = toDetail(view({ queued: true }));

    expect({ id: detail.id, status: detail.status, summary: detail.summary }).toEqual({
      id: 'item-1',
      status: 'queued',
      summary: '',
    });
  });
});

describe('toCategory', () => {
  it('should carry the level, the view and the order', () => {
    expect(
      toCategory({
        id: 'c2',
        name: 'Postres',
        parentId: 'c1',
        view: 'photos',
        order: 3,
        createdAt: 1,
        updatedAt: 2,
      }),
    ).toEqual({ id: 'c2', name: 'Postres', parentId: 'c1', view: 'photos', order: 3 });
  });
});
