import { describe, expect, it } from 'vitest';
import { encryptRecord, type DataKey } from '../crypto/records';
import { decodeRecord, encodeRecord, fitItem, openRecord, sealRecord } from './codec';
import { SyncError } from './errors';
import type { Category, Item, RecordValue } from './model';

async function dataKey(): Promise<DataKey> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  return key as DataKey;
}

const ID = '7f1f0c4e-2b9a-4c1e-9d3a-5b6c7d8e9f00';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: ID,
    url: 'https://example.com/a',
    source: 'web',
    type: 'article',
    preview: {
      title: 'Title',
      description: null,
      siteName: null,
      author: null,
      imageUrl: null,
      publishedAt: null,
    },
    content: { kind: 'article', html: '<p>Hi</p>', text: 'Hi' },
    thumbnail: { type: 'image/webp', bytes: new Uint8Array([1, 2, 3, 250]) },
    categoryId: null,
    customTitle: null,
    note: '',
    starred: false,
    read: false,
    readAt: null,
    savedAt: 1,
    updatedAt: 2,
    ...overrides,
  };
}

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: ID,
    name: 'Cocina',
    parentId: null,
    view: 'list',
    order: 2,
    createdAt: 1,
    updatedAt: 3,
    ...overrides,
  };
}

function without(value: object, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

/** The fields of a version 2 item as the codec writes them. */
function itemJson(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const fields = without(item(), ['id', 'thumbnail']);
  return { v: 2, kind: 'item', ...fields, thumbnailType: 'image/webp', ...overrides };
}

function categoryJson(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { v: 2, kind: 'category', ...without(category(), ['id']), ...overrides };
}

/** A version 1 item, as older versions wrote it. */
function itemV1(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base = without(item(), [
    'id',
    'thumbnail',
    'type',
    'customTitle',
    'note',
    'starred',
    'read',
    'readAt',
  ]);
  return {
    ...base,
    v: 1,
    kind: 'item',
    tagIds: ['t1'],
    priority: 'medium',
    status: 'pending',
    statusChangedAt: null,
    thumbnailType: null,
    ...overrides,
  };
}

function rawRecord(json: unknown, tail = new Uint8Array()): Uint8Array {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const bytes = new Uint8Array(5 + body.length + tail.length);
  bytes[0] = 1;
  new DataView(bytes.buffer).setUint32(1, body.length);
  bytes.set(body, 5);
  bytes.set(tail, 5 + body.length);
  return bytes;
}

describe('codec', () => {
  it.each<RecordValue>([
    { kind: 'item', value: item() },
    {
      kind: 'item',
      value: item({ thumbnail: null, preview: null, content: null }),
    },
    {
      kind: 'item',
      value: item({ canonicalUrl: 'https://www.tiktok.com/@ana/video/7' }),
    },
    {
      kind: 'item',
      value: item({
        type: 'reel',
        customTitle: 'Mi título',
        note: 'Etiquetas: a, b\nsegunda línea',
        starred: true,
        read: true,
        readAt: 5,
        categoryId: 'c1',
      }),
    },
    { kind: 'category', value: category() },
    { kind: 'category', value: category({ parentId: 'c1', view: 'photos' }) },
  ])('should encrypt and decrypt a $kind record unchanged', async (record) => {
    const key = await dataKey();

    const blob = await sealRecord(key, record);

    expect(await openRecord(key, ID, record.kind, blob)).toEqual({ record, legacy: null });
  });

  it('should write schema version 2 with only the fields of the model', () => {
    const view = { ...item(), title: 'shown', category: null, queued: true };

    const bytes = encodeRecord({ kind: 'item', value: view });
    const json = JSON.parse(
      new TextDecoder().decode(bytes.slice(5, 5 + new DataView(bytes.buffer).getUint32(1))),
    ) as Record<string, unknown>;

    expect({
      v: json.v,
      extra: Object.keys(json).filter((key) => ['title', 'category', 'queued', 'id'].includes(key)),
      removed: ['status', 'priority', 'tagIds', 'statusChangedAt'].filter((key) => key in json),
    }).toEqual({ v: 2, extra: [], removed: [] });
  });

  it('should keep the thumbnail as raw bytes after the JSON', () => {
    const bytes = encodeRecord({ kind: 'item', value: item() });

    expect([...bytes.slice(-4)]).toEqual([1, 2, 3, 250]);
  });

  it('should reject a blob opened as another kind', async () => {
    const key = await dataKey();
    const blob = await sealRecord(key, { kind: 'category', value: category() });

    await expect(openRecord(key, ID, 'item', blob)).rejects.toThrow('Kind does not match');
  });

  it('should reject a blob opened under another id', async () => {
    const key = await dataKey();
    const blob = await sealRecord(key, { kind: 'item', value: item() });

    await expect(openRecord(key, 'other-id', 'item', blob)).rejects.toMatchObject({
      code: 'DECRYPTION_FAILED',
    });
  });

  it.each([
    ['an unknown format byte', new Uint8Array([2, 0, 0, 0, 0])],
    ['a header longer than the bytes', new Uint8Array([1, 0, 0, 1, 0])],
    ['an unknown schema version', rawRecord({ v: 3, kind: 'category', name: 'x' })],
    ['an unknown kind', rawRecord({ v: 2, kind: 'note' })],
    ['a version 2 tag', rawRecord({ v: 2, kind: 'tag', name: 'x', createdAt: 1 })],
    ['a version 2 item that is not a JSON object', rawRecord('item')],
    ['a missing field', rawRecord(itemJson({ note: undefined }))],
    ['a note that is not text', rawRecord(itemJson({ note: 3 }))],
    ['a starred that is not a boolean', rawRecord(itemJson({ starred: 'yes' }))],
    ['a read that is not a boolean', rawRecord(itemJson({ read: 1 }))],
    ['a missing read', rawRecord(itemJson({ read: undefined }))],
    ['a read date on an unread item', rawRecord(itemJson({ read: false, readAt: 4 }))],
    ['a read date that is not a number', rawRecord(itemJson({ read: true, readAt: 'today' }))],
    ['an unknown type', rawRecord(itemJson({ type: 'thread' }))],
    ['a missing type', rawRecord(itemJson({ type: undefined }))],
    ['a title that is not text', rawRecord(itemJson({ customTitle: 4 }))],
    ['a leftover status', rawRecord(itemJson({ status: 'pending' }))],
    ['a leftover priority', rawRecord(itemJson({ priority: 'high' }))],
    ['leftover tags', rawRecord(itemJson({ tagIds: [] }))],
    ['a preview that is not an object', rawRecord(itemJson({ preview: 3 }))],
    ['an unknown thumbnail type', rawRecord(itemJson({ thumbnailType: 'image/svg+xml' }))],
    ['an unknown content kind', rawRecord(itemJson({ content: { kind: 'video', text: '' } }))],
    ['an unknown source', rawRecord(itemJson({ source: 'facebook' }))],
    ['a category with an unknown view', rawRecord(categoryJson({ view: 'grid' }))],
    ['a category without a view', rawRecord(categoryJson({ view: undefined }))],
    ['a category whose parent is not text', rawRecord(categoryJson({ parentId: 4 }))],
    ['a category that is its own parent', rawRecord(categoryJson({ parentId: ID }))],
    ['a category with a non-finite order', rawRecord(categoryJson({ order: 'first' }))],
  ])('should reject a record with %s', (_name, bytes) => {
    expect(() => decodeRecord(ID, bytes)).toThrow();
  });

  it('should reject a version 1 record that does not match its schema', () => {
    const bad = [
      rawRecord(itemV1({ status: 'archived' })),
      rawRecord(itemV1({ priority: 'urgent' })),
      rawRecord(itemV1({ tagIds: 'a' })),
      rawRecord(itemV1({ statusChangedAt: 'later' })),
      rawRecord({ v: 1, kind: 'tag', createdAt: 1 }),
      rawRecord({ v: 1, kind: 'note' }),
      rawRecord({ v: 1, kind: 'category', name: 'x' }),
    ];

    expect(bad.map((bytes) => () => decodeRecord(ID, bytes))).toSatisfy(
      (calls: (() => unknown)[]) => calls.every((call) => throws(call)),
    );
  });

  it('should accept a version 2 item that is read without a date', () => {
    const { record } = decodeRecord(ID, rawRecord(itemJson({ read: true, readAt: null })));

    expect(record.kind === 'item' && record.value.read).toBe(true);
  });
});

function throws(call: () => unknown): boolean {
  try {
    call();
    return false;
  } catch {
    return true;
  }
}

describe('reading version 1 records', () => {
  it('should read a version 1 item in the current shape and keep what it cannot hold', () => {
    const thumbnail = new Uint8Array([9, 8, 7]);
    const bytes = rawRecord(
      itemV1({
        priority: 'high',
        status: 'read',
        statusChangedAt: 99,
        tagIds: ['a', 'b'],
        thumbnailType: 'image/webp',
        content: { kind: 'article', html: '<p>Hi</p>', text: 'Hi' },
      }),
      thumbnail,
    );

    const { record, legacy } = decodeRecord(ID, bytes);

    expect({ record, legacy }).toEqual({
      record: {
        kind: 'item',
        value: item({
          thumbnail: { type: 'image/webp', bytes: thumbnail },
          starred: true,
          read: true,
          readAt: 99,
        }),
      },
      legacy: { tagIds: ['a', 'b'], discarded: false },
    });
  });

  it.each([
    ['pending', 'high', { read: false, readAt: null, starred: true }],
    ['pending', 'medium', { read: false, readAt: null, starred: false }],
    ['pending', 'low', { read: false, readAt: null, starred: false }],
    ['pending', null, { read: false, readAt: null, starred: false }],
    ['read', null, { read: true, readAt: null, starred: false }],
  ])('should turn %s with priority %s into the current marks', (status, priority, expected) => {
    const { record } = decodeRecord(ID, rawRecord(itemV1({ status, priority })));

    expect(record.kind === 'item' && record.value).toMatchObject(expected);
  });

  it('should flag a discarded item and read it as unread', () => {
    const { record, legacy } = decodeRecord(
      ID,
      rawRecord(itemV1({ status: 'discarded', statusChangedAt: 5 })),
    );

    expect({ read: record.kind === 'item' && record.value.read, legacy }).toEqual({
      read: false,
      legacy: { tagIds: ['t1'], discarded: true },
    });
  });

  it.each([
    ['https://www.instagram.com/reel/C1/', 'instagram', 'reel'],
    ['https://www.instagram.com/p/C1/', 'instagram', 'post'],
    ['https://www.instagram.com/tv/C1/', 'instagram', 'video'],
    ['https://vm.tiktok.com/ZM1/', 'tiktok', 'video'],
    ['https://x.com/ana/status/1', 'x', 'post'],
    ['https://example.com/a', 'web', 'article'],
  ])('should work out the type of %s', (url, source, type) => {
    const { record } = decodeRecord(ID, rawRecord(itemV1({ url, source })));

    expect(record.kind === 'item' && record.value.type).toBe(type);
  });

  it('should read a version 1 category as a top-level list', () => {
    const { record, legacy } = decodeRecord(
      ID,
      rawRecord({ v: 1, kind: 'category', name: 'Cocina', order: 2, createdAt: 1, updatedAt: 3 }),
    );

    expect({ record, legacy }).toEqual({
      record: { kind: 'category', value: category() },
      legacy: null,
    });
  });

  it('should read a version 1 tag, only to migrate it', async () => {
    const key = await dataKey();
    const blob = await encryptRecord(
      key,
      ID,
      rawRecord({ v: 1, kind: 'tag', name: 'cena', createdAt: 1 }),
    );

    expect(await openRecord(key, ID, 'tag', blob)).toEqual({
      record: { kind: 'tag', value: { id: ID, name: 'cena' } },
      legacy: null,
    });
  });

  it('should reject a version 1 tag opened as another kind', async () => {
    const key = await dataKey();
    const blob = await encryptRecord(
      key,
      ID,
      rawRecord({ v: 1, kind: 'tag', name: 'x', createdAt: 1 }),
    );

    await expect(openRecord(key, ID, 'item', blob)).rejects.toThrow('Kind does not match');
  });
});

describe('opening a blob', () => {
  it('should read an encrypted record that is not in the expected format as an error', async () => {
    const key = await dataKey();
    const blob = await encryptRecord(key, ID, new TextEncoder().encode('{"title":"x"}'));

    await expect(openRecord(key, ID, 'item', blob)).rejects.toThrow();
  });
});

describe('fitItem', () => {
  const size = (value: Item) => encodeRecord({ kind: 'item', value }).length;

  it('should leave an item that fits untouched', () => {
    const value = item();

    expect(fitItem(value)).toBe(value);
  });

  it('should drop the HTML first and keep the text', () => {
    const value = item({ content: { kind: 'article', html: 'x'.repeat(5000), text: 'body' } });

    const fitted = fitItem(value, size(value) - 100);

    expect(fitted.content).toEqual({ kind: 'article', text: 'body' });
  });

  it('should then cut the text to fit', () => {
    const value = item({ content: { kind: 'article', text: 'ñ'.repeat(5000) } });
    const max = size(value) - 3000;

    const fitted = fitItem(value, max);

    expect({
      fits: size(fitted) <= max,
      cut: (fitted.content?.text.length ?? 0) < 5000,
      thumbnail: fitted.thumbnail !== null,
    }).toEqual({ fits: true, cut: true, thumbnail: true });
  });

  it('should not leave half a surrogate pair when cutting', () => {
    const value = item({ content: { kind: 'article', text: '😀'.repeat(1000) }, thumbnail: null });

    const fitted = fitItem(value, size(value) - 1001);

    expect(/[\uD800-\uDBFF]$/.test(fitted.content?.text ?? '')).toBe(false);
  });

  it('should finally drop the thumbnail', () => {
    const value = item({
      content: null,
      thumbnail: { type: 'image/jpeg', bytes: new Uint8Array(4000) },
    });

    expect(fitItem(value, size(value) - 1000).thumbnail).toBeNull();
  });

  it('should fail with TOO_LARGE when nothing else can go', () => {
    const value = item({ content: null, thumbnail: null });

    expect(() => fitItem(value, 10)).toThrow(SyncError);
  });
});
