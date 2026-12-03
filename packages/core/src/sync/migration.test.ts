import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { fromBase64Url, toBase64Url } from '../crypto/encoding';
import { decryptRecord, encryptRecord, type DataKey } from '../crypto/records';
import { FakeRecordsServer } from '../test/fake-records-server';
import { createIndexedDbRecordCache } from './cache';
import { createSyncClient } from './client';
import { decodeRecord } from './codec';
import { migrateItem, tagsLine } from './legacy';
import { MAX_NOTE_LENGTH, type Item } from './model';
import { RECORDS_PATH, type RecordKind } from './protocol';

const TOKEN = 'token-a';
const ids = {
  tagDinner: '00000000-0000-4000-8000-0000000000a1',
  tagQuick: '00000000-0000-4000-8000-0000000000a2',
  category: '00000000-0000-4000-8000-0000000000b1',
  starredInCategory: '00000000-0000-4000-8000-0000000000c1',
  readWithoutTags: '00000000-0000-4000-8000-0000000000c2',
  tagged: '00000000-0000-4000-8000-0000000000c3',
  discarded: '00000000-0000-4000-8000-0000000000c4',
};
const THUMBNAIL = new Uint8Array([7, 0, 255, 1, 2, 3]);

async function dataKey(): Promise<DataKey> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  return key as DataKey;
}

function plaintext(json: Record<string, unknown>, tail: Uint8Array = new Uint8Array()): Uint8Array {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const bytes = new Uint8Array(5 + body.length + tail.length);
  bytes[0] = 1;
  new DataView(bytes.buffer).setUint32(1, body.length);
  bytes.set(body, 5);
  bytes.set(tail, 5 + body.length);
  return bytes;
}

function legacyItem(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    v: 1,
    kind: 'item',
    url: 'https://example.com/a',
    source: 'web',
    preview: null,
    content: { kind: 'article', html: '<p>Hi</p>', text: 'Hi' },
    categoryId: null,
    tagIds: [],
    priority: null,
    status: 'pending',
    savedAt: 10,
    updatedAt: 10,
    statusChangedAt: null,
    thumbnailType: null,
    ...overrides,
  };
}

/** What an account written by the previous version holds. */
async function seed(server: FakeRecordsServer, key: DataKey): Promise<void> {
  const records: {
    id: string;
    kind: RecordKind;
    json: Record<string, unknown>;
    tail?: Uint8Array;
  }[] = [
    { id: ids.tagDinner, kind: 'tag', json: { v: 1, kind: 'tag', name: 'cena', createdAt: 1 } },
    { id: ids.tagQuick, kind: 'tag', json: { v: 1, kind: 'tag', name: 'rápido', createdAt: 1 } },
    {
      id: ids.category,
      kind: 'category',
      json: { v: 1, kind: 'category', name: 'Cocina', order: 0, createdAt: 1, updatedAt: 1 },
    },
    {
      id: ids.starredInCategory,
      kind: 'item',
      json: legacyItem({
        url: 'https://example.com/starred',
        priority: 'high',
        categoryId: ids.category,
        tagIds: [ids.tagDinner, ids.tagQuick],
        thumbnailType: 'image/webp',
        savedAt: 30,
      }),
      tail: THUMBNAIL,
    },
    {
      id: ids.readWithoutTags,
      kind: 'item',
      json: legacyItem({
        url: 'https://example.com/read',
        priority: 'medium',
        status: 'read',
        statusChangedAt: 50,
        savedAt: 20,
      }),
    },
    {
      id: ids.tagged,
      kind: 'item',
      json: legacyItem({
        url: 'https://example.com/tagged',
        priority: 'low',
        tagIds: [ids.tagDinner, 'gone-tag'],
        savedAt: 10,
      }),
    },
    {
      id: ids.discarded,
      kind: 'item',
      json: legacyItem({
        url: 'https://example.com/discarded',
        status: 'discarded',
        tagIds: [ids.tagQuick],
        savedAt: 5,
      }),
    },
  ];
  const operations = [];
  for (const { id, kind, json, tail } of records) {
    const blob = await encryptRecord(key, id, plaintext(json, tail ?? new Uint8Array()));
    operations.push({ op: 'create', id, kind, blob: toBase64Url(blob) });
  }
  await server.fetch(`https://stash.test${RECORDS_PATH}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ operations }),
  });
}

async function device(server: FakeRecordsServer, key: DataKey, factory = new IDBFactory()) {
  const network = { online: true };
  let clock = 1_000_000;
  const client = createSyncClient({
    baseUrl: 'https://stash.test',
    fetch: (input, init) => {
      if (!network.online) return Promise.reject(new TypeError('Failed to fetch'));
      return server.fetch(input, init);
    },
    getToken: async () => TOKEN,
    getDataKey: async () => key,
    cache: createIndexedDbRecordCache({ indexedDB: factory }),
    isOnline: () => network.online,
    now: () => (clock += 1000),
  });
  await client.open();
  return { client, network, factory };
}

async function legacyAccount() {
  const server = new FakeRecordsServer();
  const key = await dataKey();
  await seed(server, key);
  const phone = await device(server, key);
  await phone.client.sync();
  return { server, key, ...phone };
}

function item(client: { getItem: (id: string) => unknown }, id: string) {
  return client.getItem(id) as Item & { title: string };
}

async function stored(server: FakeRecordsServer, key: DataKey, id: string) {
  const row = server.rows().get(id);
  const bytes = await decryptRecord(key, id, fromBase64Url(row?.blob as string));
  return { row, bytes, ...decodeRecord(id, bytes) };
}

describe('reading an account written by the previous version', () => {
  it('should show its items in the current shape before anything is migrated', async () => {
    const { client } = await legacyAccount();

    expect(
      client.listItems().map(({ url, read, starred, note, category }) => ({
        url,
        read,
        starred,
        note,
        category: category?.name ?? null,
      })),
    ).toEqual([
      {
        url: 'https://example.com/starred',
        read: false,
        starred: true,
        note: '',
        category: 'Cocina',
      },
      { url: 'https://example.com/read', read: true, starred: false, note: '', category: null },
      { url: 'https://example.com/tagged', read: false, starred: false, note: '', category: null },
    ]);
  });

  it('should hide the discarded item from lists, search and edits', async () => {
    const { client } = await legacyAccount();

    await expect(client.setRead(ids.discarded, true)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect({
      listed: client.listItems().some(({ id }) => id === ids.discarded),
      found: client.search({ query: 'discarded' }).length,
      got: client.getItem(ids.discarded),
    }).toEqual({ listed: false, found: 0, got: null });
  });
});

describe('saving a link whose earlier copy was discarded', () => {
  it('should create a new item, as for a deleted one', async () => {
    const { client } = await legacyAccount();

    const saved = await client.saveLink({ url: 'https://example.com/discarded' });

    expect(saved.alreadySaved).toBe(false);
  });
});

describe('migrate', () => {
  it('should turn status, priority and tags into read, starred and a note line', async () => {
    const { client } = await legacyAccount();

    const summary = await client.migrate();

    const rows = [ids.starredInCategory, ids.readWithoutTags, ids.tagged].map((id) => {
      const { read, readAt, starred, note, categoryId } = item(client, id);
      return { read, readAt, starred, note, categoryId };
    });
    expect({ migrated: summary.migrated, rows }).toEqual({
      migrated: 3,
      rows: [
        {
          read: false,
          readAt: null,
          starred: true,
          note: 'Etiquetas: cena, rápido',
          categoryId: ids.category,
        },
        { read: true, readAt: 50, starred: false, note: '', categoryId: null },
        { read: false, readAt: null, starred: false, note: 'Etiquetas: cena', categoryId: null },
      ],
    });
  });

  it('should write every migrated item again as version 2, thumbnail included byte for byte', async () => {
    const { client, server, key } = await legacyAccount();

    await client.migrate();
    const { bytes, record, legacy } = await stored(server, key, ids.starredInCategory);

    const json = JSON.parse(
      new TextDecoder().decode(
        bytes.slice(5, 5 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(1)),
      ),
    ) as Record<string, unknown>;
    expect({
      v: json.v,
      legacy,
      thumbnail: record.kind === 'item' && [...(record.value.thumbnail?.bytes ?? [])],
      html: record.kind === 'item' && record.value.content?.html,
    }).toEqual({ v: 2, legacy: null, thumbnail: [...THUMBNAIL], html: '<p>Hi</p>' });
  });

  it('should delete the tag records, after the items that used them are written', async () => {
    const { client, server } = await legacyAccount();
    const before = server.pushes.length;

    const summary = await client.migrate();

    const operations = server.pushes.slice(before).flat();
    const firstDelete = operations.findIndex(({ op }) => op === 'delete');
    expect({
      tagsDeleted: summary.tagsDeleted,
      deleted: operations.filter(({ op }) => op === 'delete').map(({ id, kind }) => [id, kind]),
      puts: operations.filter(({ op }) => op === 'put').length,
      putsFirst: operations.slice(0, firstDelete).every(({ op }) => op === 'put'),
      dinnerTombstone: server.rows().get(ids.tagDinner)?.blob,
    }).toEqual({
      tagsDeleted: 1,
      deleted: [[ids.tagDinner, 'tag']],
      puts: 3,
      putsFirst: true,
      dinnerTombstone: null,
    });
  });

  it('should leave the discarded item as it was and return it with its tag names', async () => {
    const { client, server, key } = await legacyAccount();
    const blobBefore = server.rows().get(ids.discarded)?.blob;

    const summary = await client.migrate();
    const { legacy } = await stored(server, key, ids.discarded);

    expect({
      discarded: summary.discarded.map(({ id, url, tagNames }) => ({ id, url, tagNames })),
      untouched: server.rows().get(ids.discarded)?.blob === blobBefore,
      stillLegacy: legacy?.discarded,
      itsTagKept: server.rows().get(ids.tagQuick)?.blob !== null,
    }).toEqual({
      discarded: [
        { id: ids.discarded, url: 'https://example.com/discarded', tagNames: ['rápido'] },
      ],
      untouched: true,
      stillLegacy: true,
      itsTagKept: true,
    });
  });

  it('should write nothing the second time', async () => {
    const { client, server } = await legacyAccount();
    await client.migrate();
    const pushes = server.pushes.length;
    const head = server.head();

    const again = await client.migrate();

    expect({
      migrated: again.migrated,
      tagsDeleted: again.tagsDeleted,
      discarded: again.discarded.length,
      pushed: server.pushes.length - pushes,
      head: server.head() - head,
    }).toEqual({ migrated: 0, tagsDeleted: 0, discarded: 1, pushed: 0, head: 0 });
  });

  it('should write nothing on a clean account', async () => {
    const server = new FakeRecordsServer();
    const { client } = await device(server, await dataKey());
    await client.saveLink({ url: 'https://example.com/new' });
    const pushes = server.pushes.length;

    const summary = await client.migrate();

    expect({ summary, pushed: server.pushes.length - pushes }).toEqual({
      summary: { migrated: 0, tagsDeleted: 0, discarded: [] },
      pushed: 0,
    });
  });

  it('should leave items already in version 2 alone when both formats are mixed', async () => {
    const { client, server } = await legacyAccount();
    const fresh = await client.saveLink({ url: 'https://example.com/fresh' });
    await client.editItem(fresh.id, { note: 'mía' });
    const before = server.rows().get(fresh.id)?.blob;

    const summary = await client.migrate();

    expect({
      migrated: summary.migrated,
      untouched: server.rows().get(fresh.id)?.blob === before,
      note: item(client, fresh.id).note,
    }).toEqual({ migrated: 3, untouched: true, note: 'mía' });
  });

  it('should give another device the migrated items and nothing left to migrate', async () => {
    const { client, server, key } = await legacyAccount();
    await client.migrate();
    const other = await device(server, key);

    await other.client.sync();
    const summary = await other.client.migrate();

    expect({
      items: other.client.listItems().length,
      migrated: summary.migrated,
      discarded: summary.discarded.length,
    }).toEqual({ items: 3, migrated: 0, discarded: 1 });
  });

  it("should keep the names of a discarded item's tags after a restart", async () => {
    const { client, server, key, factory } = await legacyAccount();
    await client.migrate();

    const restarted = await device(server, key, factory);
    await restarted.client.sync();

    expect(restarted.client.listDiscarded().map(({ tagNames }) => tagNames)).toEqual([['rápido']]);
  });

  it('should need a connection and change nothing without it', async () => {
    const { client, server, network } = await legacyAccount();
    network.online = false;
    const head = server.head();

    await expect(client.migrate()).rejects.toMatchObject({ code: 'OFFLINE' });

    expect(server.head()).toBe(head);
  });

  it('should finish a migration that was cut short', async () => {
    const { client, server } = await legacyAccount();
    server.nextError = { status: 503, code: 'INTERNAL_ERROR' };
    await expect(client.migrate()).rejects.toBeInstanceOf(Error);

    const summary = await client.migrate();

    expect({ migrated: summary.migrated, tagsDeleted: summary.tagsDeleted }).toEqual({
      migrated: 3,
      tagsDeleted: 1,
    });
  });
});

describe('deleteDiscarded', () => {
  it('should delete the discarded items and the tags only they needed', async () => {
    const { client, server } = await legacyAccount();
    await client.migrate();

    const count = await client.deleteDiscarded();

    expect({
      count,
      itemGone: server.rows().get(ids.discarded)?.blob,
      tagGone: server.rows().get(ids.tagQuick)?.blob,
      left: client.listDiscarded(),
      items: client.listItems().length,
    }).toEqual({ count: 1, itemGone: null, tagGone: null, left: [], items: 3 });
  });

  it('should find nothing to delete once it is done', async () => {
    const { client, server } = await legacyAccount();
    await client.migrate();
    await client.deleteDiscarded();
    const pushes = server.pushes.length;

    const count = await client.deleteDiscarded();

    expect({ count, pushed: server.pushes.length - pushes }).toEqual({ count: 0, pushed: 0 });
  });

  it('should keep the tags of items not migrated yet, so a later migration still writes them', async () => {
    const { client, server } = await legacyAccount();

    await client.deleteDiscarded();
    await client.migrate();

    expect({
      notes: [ids.starredInCategory, ids.tagged].map((id) => item(client, id).note),
      items: client.listItems().length,
      tagsLeft: [...server.rows().values()].filter(
        ({ kind, blob }) => kind === 'tag' && blob !== null,
      ).length,
    }).toEqual({
      notes: ['Etiquetas: cena, rápido', 'Etiquetas: cena'],
      items: 3,
      tagsLeft: 0,
    });
  });
});

describe('migrateItem', () => {
  const base: Item = {
    id: 'i',
    url: 'https://example.com',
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
    savedAt: 1,
    updatedAt: 1,
  };
  const tags = new Map([
    ['a', 'cena'],
    ['b', 'rápido'],
  ]);

  it('should list the tags in the item order, once each, skipping the ones that are gone', () => {
    const migrated = migrateItem(base, { tagIds: ['b', 'a', 'b', 'zzz'], discarded: false }, tags);

    expect(migrated.note).toBe('Etiquetas: rápido, cena');
  });

  it('should leave the note empty when the item had no tags', () => {
    expect(migrateItem(base, { tagIds: [], discarded: false }, tags).note).toBe('');
    expect(tagsLine([])).toBe('');
  });

  it('should add the line after an existing note and give the same result every time', () => {
    const noted = { ...base, note: 'Con ajo' };
    const legacy = { tagIds: ['a'], discarded: false };

    expect([migrateItem(noted, legacy, tags), migrateItem(noted, legacy, tags)]).toEqual([
      { ...noted, note: 'Con ajo\nEtiquetas: cena' },
      { ...noted, note: 'Con ajo\nEtiquetas: cena' },
    ]);
  });

  it('should cut a note that would be too long', () => {
    const many = new Map(Array.from({ length: 800 }, (_, i) => [`t${i}`, `etiqueta-${i}`]));

    const migrated = migrateItem(base, { tagIds: [...many.keys()], discarded: false }, many);

    expect(migrated.note.length).toBe(MAX_NOTE_LENGTH);
  });
});
