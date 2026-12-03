/**
 * Sync client: the decrypted copy of the account's records in memory, the encrypted local cache
 * and the offline queue, kept in step with the server.
 *
 * Online with cache: without connection the app reads the cache and can save new links, which
 * wait in the queue and upload once when the connection is back. Every other change (classify,
 * mark, rename, delete...) needs the network and fails with `OFFLINE` without it. Conflicts are
 * resolved by the server: the last write wins.
 */
import { fromBase64Url, toBase64Url } from '../crypto/encoding';
import type { DataKey } from '../crypto/records';
import { createIndexedDbRecordCache, type CachedRecord, type RecordCache } from './cache';
import { fitItem, openRecord, sealRecord, type StoredRecord } from './codec';
import { SyncError, type SyncErrorCode } from './errors';
import { migrateItem, type LegacyItem } from './legacy';
import {
  CATEGORY_VIEWS,
  categoryName,
  customTitle,
  detectItemType,
  detectSource,
  httpUrl,
  itemTitle,
  noteText,
  type Category,
  type CategoryViewMode,
  type Item,
  type ItemContent,
  type ItemPreview,
  type RecordValue,
  type Source,
  type Thumbnail,
} from './model';
import {
  MAX_PUSH_BODY_BYTES,
  MAX_PUSH_RECORDS,
  type PushOperation,
  type RecordKind,
} from './protocol';
import { searchItems, type ItemFilters, type ItemView, type SearchResult } from './search';
import { createTransport, type Transport, type TransportOptions } from './transport';
import { urlKey } from './url-key';

export interface SyncClientOptions extends TransportOptions {
  /** The session's bearer token, or null when logged out (`accountClient.getSession()`). */
  readonly getToken: () => Promise<string | null>;
  /** The remembered data key, or null when locked (`dataKeyStore.load()`). */
  readonly getDataKey: () => Promise<DataKey | null>;
  /** Defaults to `createIndexedDbRecordCache()`. */
  readonly cache?: RecordCache;
  /** Defaults to `navigator.onLine`. */
  readonly isOnline?: () => boolean;
  readonly now?: () => number;
  /** Record ids; defaults to `crypto.randomUUID()`. Never derived from the content. */
  readonly newId?: () => string;
  /** Injectable for tests. */
  readonly transport?: Transport;
}

export interface SaveLinkInput {
  readonly url: string;
  /** Detected from the URL when missing. */
  readonly source?: Source;
  readonly preview?: ItemPreview | null;
  readonly content?: ItemContent | null;
  readonly thumbnail?: Thumbnail | null;
  readonly categoryId?: string | null;
  /** The title to show instead of the page's. */
  readonly title?: string | null;
  readonly starred?: boolean;
}

/** The item a save ended in; `alreadySaved` when that link was already in Stash and nothing was created. */
export type SavedLink = ItemView & { readonly alreadySaved: boolean };

export interface Classification {
  /** A category or subcategory id; null moves the item to the inbox. */
  readonly categoryId?: string | null;
  readonly starred?: boolean;
}

/** What the user can edit of an item by hand. */
export interface ItemEdit {
  /** The title to show instead of the page's; null or empty goes back to the page's. */
  readonly title?: string | null;
  readonly note?: string;
}

export interface CategoryOptions {
  /** A top-level category to hang this one from; null or missing makes it top-level. */
  readonly parentId?: string | null;
  readonly view?: CategoryViewMode;
}

/** What reading a link produced, to store once it has been extracted. */
export interface ReadResult {
  readonly source?: Source;
  /** Where the page really lives, when that is not the saved link (see `Item.canonicalUrl`). */
  readonly canonicalUrl?: string;
  readonly preview: ItemPreview | null;
  readonly content: ItemContent | null;
  readonly thumbnail?: Thumbnail | null;
}

export interface CategoryView extends Category {
  /** Items directly in this category (the ones in its subcategories are not counted). */
  readonly count: number;
}

/** An item saved before the update that was discarded: it is deleted only on confirmation. */
export interface DiscardedItem extends ItemView {
  /** Names of the tags it had, which are no longer anywhere else. */
  readonly tagNames: readonly string[];
}

export interface MigrationSummary {
  /** Items written again in the current format. */
  readonly migrated: number;
  /** Legacy tag records deleted. */
  readonly tagsDeleted: number;
  /** Discarded items still waiting for `deleteDiscarded`. */
  readonly discarded: readonly DiscardedItem[];
}

export interface SyncSummary {
  /** Queued records uploaded. */
  readonly uploaded: number;
  /** Records received from the server (changes and deletions). */
  readonly received: number;
  /** Records that could not be decrypted or read and were skipped. */
  readonly skipped: number;
}

/** Reverts a change; it needs the network like any other change. */
export type Undo = () => Promise<void>;

export interface SyncClient {
  /** Loads the local cache into memory. Works offline; call it before reading. */
  open(): Promise<void>;
  /** Uploads the queue, then pulls every change since the last cursor. One run at a time. */
  sync(): Promise<SyncSummary>;

  listItems(): ItemView[];
  getItem(id: string): ItemView | null;
  search(filters?: ItemFilters): SearchResult[];
  /**
   * Saves a link. Offline, or if the upload fails for lack of connection or a passing server
   * failure, it is queued: a save is never lost.
   *
   * A link that is already saved (also waiting in the queue, and whatever its status) creates
   * nothing: the existing item comes back with `alreadySaved: true`. Links are compared by
   * `urlKey`, against both its saved address and the canonical one a read found; a deleted item
   * no longer counts.
   */
  saveLink(input: SaveLinkInput): Promise<SavedLink>;
  /** Stores what reading the link produced (preview, content, thumbnail). */
  setReadResult(id: string, result: ReadResult): Promise<void>;
  classify(id: string, change: Classification): Promise<void>;
  /** Edits the title or the note. */
  editItem(id: string, edit: ItemEdit): Promise<void>;
  /** Marks read or unread; the returned undo restores the previous mark. */
  setRead(id: string, read: boolean): Promise<Undo>;
  /** Deletes the item; the returned undo brings it back. */
  deleteItem(id: string): Promise<Undo>;

  /** Categories in order of importance. */
  listCategories(): CategoryView[];
  /**
   * Creates a category, or a subcategory when `parentId` is given. There is a single level: the
   * parent must be a top-level category.
   */
  createCategory(name: string, options?: CategoryOptions): Promise<Category>;
  renameCategory(id: string, name: string): Promise<void>;
  setCategoryView(id: string, view: CategoryViewMode): Promise<void>;
  /**
   * Moves a category under a top-level one, or back to the top level with null. A category that
   * has subcategories cannot become a subcategory.
   */
  moveCategory(id: string, parentId: string | null): Promise<void>;
  /**
   * Deletes the category and its subcategories; their items go to the inbox, none is deleted.
   * The returned undo writes them back: the categories as they were, and the items that moved
   * (those the person has not placed elsewhere since).
   */
  deleteCategory(id: string): Promise<Undo>;
  /** New order among siblings: every category id of one level, most important first. */
  reorderCategories(ids: readonly string[]): Promise<void>;

  /**
   * Writes the items and categories of older versions again in the current format, in place. Call
   * it once a sync has pulled everything (tags may arrive after the items that use them). It is
   * safe to repeat: with nothing left to migrate it writes nothing. Discarded items are not
   * touched; they come back in `discarded` until `deleteDiscarded` removes them.
   */
  migrate(): Promise<MigrationSummary>;
  /** Items discarded in an older version, not yet deleted. */
  listDiscarded(): DiscardedItem[];
  /** Deletes the discarded items, and the legacy tags that no item still to migrate needs. */
  deleteDiscarded(): Promise<number>;

  /** Records saved offline that have not been uploaded yet. */
  pendingUploads(): number;
  /** Forgets everything local: memory, cache and queue. Hook it to the account's `onLogout`. */
  clear(): Promise<void>;
  /** Called after any change of the local data. Returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

/** Whether the item is the link with this `urlKey`, by its saved address or its canonical one. */
function sameLink(item: Item, key: string): boolean {
  return (
    urlKey(item.url) === key ||
    (item.canonicalUrl !== undefined && urlKey(item.canonicalUrl) === key)
  );
}

interface ValueOf {
  item: Item;
  category: Category;
}

interface Entry {
  /** What the blob held. A legacy tag is only here until the migration deletes it. */
  readonly record: StoredRecord;
  /** For an item read from an older format: what must still be migrated. */
  readonly legacy: LegacyItem | null;
  /** Server version, or null while it only exists in the queue. */
  readonly version: number | null;
  readonly queued: boolean;
}

type Change =
  | { readonly op: 'create' | 'put'; readonly record: RecordValue }
  | { readonly op: 'delete'; readonly id: string; readonly kind: RecordKind };

interface SealedChange {
  readonly change: Change;
  readonly operation: PushOperation;
  readonly bytes: Uint8Array | null;
}

/** Room left in a push body for the JSON around the blobs. */
const PUSH_BODY_BUDGET = MAX_PUSH_BODY_BYTES - 64 * 1024;
const OPERATION_OVERHEAD = 128;

/** Splits operations into pushes the server accepts: by count and by body size. */
function chunk<T extends { operation: PushOperation }>(items: readonly T[]): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const item of items) {
    const size = ('blob' in item.operation ? item.operation.blob.length : 0) + OPERATION_OVERHEAD;
    if (
      current.length > 0 &&
      (current.length === MAX_PUSH_RECORDS || bytes + size > PUSH_BODY_BUDGET)
    ) {
      chunks.push(current);
      current = [];
      bytes = 0;
    }
    current.push(item);
    bytes += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function offline(): SyncError {
  return new SyncError('OFFLINE', 'This change needs a connection');
}

/**
 * Failures after which a new save waits in the queue instead of being lost: no connection, or a
 * server that may accept it later (overloaded, rate limited, answering garbage, or a session that
 * was closed elsewhere and comes back with the next login). A save the server refuses for good
 * (quota, size, input) is not queued: retrying it would only fail again.
 */
const QUEUE_ON: ReadonlySet<SyncErrorCode> = new Set<SyncErrorCode>([
  'OFFLINE',
  'SERVER_ERROR',
  'RATE_LIMITED',
  'BAD_RESPONSE',
  'UNAUTHORIZED',
]);

function canQueueAfter(error: unknown): boolean {
  return error instanceof SyncError && QUEUE_ON.has(error.code);
}

function defaultIsOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function createSyncClient(options: SyncClientOptions): SyncClient {
  const {
    getToken,
    getDataKey,
    cache = createIndexedDbRecordCache(),
    isOnline = defaultIsOnline,
    now = Date.now,
    newId = () => crypto.randomUUID(),
    transport = createTransport(options),
  } = options;

  const entries = new Map<string, Entry>();
  /** Encrypted create operations waiting for the connection, by record id. */
  const queue = new Map<string, { kind: RecordKind; blob: Uint8Array; queuedAt: number }>();
  const listeners = new Set<() => void>();
  let cursor = '0';
  /** Bumped by `clear`: work started before it must not write anything back. */
  let epoch = 0;
  let opened: Promise<void> | null = null;
  let syncing: Promise<SyncSummary> | null = null;
  let flushing: Promise<number> | null = null;
  let lastQueuedAt = 0;

  function notify(): void {
    for (const listener of listeners) {
      try {
        listener();
      } catch (error) {
        console.error('sync: listener failed', error instanceof Error ? error.name : typeof error);
      }
    }
  }

  async function requireKey(): Promise<DataKey> {
    const key = await getDataKey();
    if (key === null) throw new SyncError('LOCKED', 'Log in to unlock your data');
    return key;
  }

  async function requireToken(): Promise<string> {
    const token = await getToken();
    if (token === null) throw new SyncError('LOCKED', 'Log in to sync');
    return token;
  }

  // Reading the decrypted copy.

  /** Items or categories, without the items discarded in an older version. */
  function valuesOf<K extends keyof ValueOf>(kind: K): ValueOf[K][] {
    const values: ValueOf[K][] = [];
    for (const { record, legacy } of entries.values()) {
      if (record.kind === kind && legacy?.discarded !== true)
        values.push(record.value as ValueOf[K]);
    }
    return values;
  }

  function category(id: string | null): Category | null {
    const entry = id === null ? undefined : entries.get(id);
    return entry?.record.kind === 'category' ? entry.record.value : null;
  }

  /** The top-level category a category hangs from; null when it is top-level or its parent is gone. */
  function parentOf(value: Category): string | null {
    const parent = category(value.parentId);
    return parent !== null && parent.parentId === null && parent.id !== value.id ? parent.id : null;
  }

  function view(item: Item, queued: boolean): ItemView {
    const resolved = category(item.categoryId);
    return {
      ...item,
      categoryId: resolved?.id ?? null,
      title: itemTitle(item),
      category: resolved,
      queued,
    };
  }

  function listItems(): ItemView[] {
    const items: ItemView[] = [];
    for (const { record, queued, legacy } of entries.values()) {
      if (record.kind === 'item' && legacy?.discarded !== true) {
        items.push(view(record.value, queued));
      }
    }
    return items.sort((a, b) => b.savedAt - a.savedAt);
  }

  function requireEntry<K extends keyof ValueOf>(
    id: string,
    kind: K,
  ): { value: ValueOf[K]; queued: boolean } {
    const entry = entries.get(id);
    if (entry === undefined || entry.record.kind !== kind || entry.legacy?.discarded === true) {
      throw new SyncError('NOT_FOUND', `No such ${kind}`);
    }
    return {
      value: entry.record.value as ValueOf[K],
      queued: entry.queued,
    };
  }

  /** The id of a top-level category to use as a parent, or an `INVALID_INPUT` error. */
  function requireParent(parentId: string | null | undefined, self?: string): string | null {
    if (parentId === null || parentId === undefined) return null;
    const parent = category(parentId);
    if (parent === null || parent.id === self || parentOf(parent) !== null) {
      throw new SyncError('INVALID_INPUT', 'A subcategory needs a top-level category as parent');
    }
    return parent.id;
  }

  // Loading the cache.

  async function load(): Promise<void> {
    const startedAt = epoch;
    const snapshot = await cache.load();
    const key = await requireKey();
    const loaded = new Map<string, Entry>();
    const broken: string[] = [];
    for (const { id, kind, version, blob } of snapshot.records) {
      try {
        const { record, legacy } = await openRecord(key, id, kind, blob);
        loaded.set(id, { record, legacy, version, queued: false });
      } catch {
        broken.push(id);
      }
    }
    const queued: [string, { kind: RecordKind; blob: Uint8Array; queuedAt: number }][] = [];
    const brokenQueue: string[] = [];
    for (const { id, kind, blob, queuedAt } of snapshot.queue) {
      try {
        const { record, legacy } = await openRecord(key, id, kind, blob);
        loaded.set(id, { record, legacy, version: null, queued: true });
        queued.push([id, { kind, blob, queuedAt }]);
      } catch {
        brokenQueue.push(id);
      }
    }
    if (startedAt !== epoch) return;
    entries.clear();
    for (const [id, entry] of loaded) entries.set(id, entry);
    queue.clear();
    for (const [id, value] of queued) queue.set(id, value);
    lastQueuedAt = Math.max(0, ...queued.map(([, value]) => value.queuedAt));
    cursor = snapshot.cursor;
    if (broken.length > 0 || brokenQueue.length > 0) {
      // A record that no longer opens (another account's key, corruption): drop it and pull
      // everything again so the server's copy replaces it.
      if (broken.length > 0) cursor = '0';
      await cache.write({ remove: broken, dequeue: brokenQueue, cursor });
    }
    notify();
  }

  function open(): Promise<void> {
    if (opened === null) {
      opened = load();
      opened.catch(() => {
        opened = null;
      });
    }
    return opened;
  }

  // Talking to the server.

  async function seal(key: DataKey, change: Change): Promise<SealedChange> {
    if (change.op === 'delete') {
      return { change, operation: { op: 'delete', id: change.id, kind: change.kind }, bytes: null };
    }
    const bytes = await sealRecord(key, change.record);
    return {
      change,
      operation: {
        op: change.op,
        id: change.record.value.id,
        kind: change.record.kind,
        blob: toBase64Url(bytes),
      },
      bytes,
    };
  }

  async function uploadQueue(): Promise<number> {
    if (queue.size === 0) return 0;
    const startedAt = epoch;
    const token = await requireToken();
    const pending = [...queue.entries()]
      .sort(([, a], [, b]) => a.queuedAt - b.queuedAt)
      .map(([id, { kind, blob }]) => ({
        id,
        kind,
        blob,
        operation: { op: 'create', id, kind, blob: toBase64Url(blob) } as PushOperation,
      }));
    let uploaded = 0;
    for (const batch of chunk(pending)) {
      const results = await transport.push(
        token,
        batch.map(({ operation }) => operation),
      );
      if (startedAt !== epoch) return uploaded;
      const put: CachedRecord[] = [];
      batch.forEach(({ id, kind, blob }, index) => {
        const result = results[index];
        const entry = entries.get(id);
        queue.delete(id);
        if (result?.applied && result.version !== null && entry !== undefined) {
          entries.set(id, { ...entry, version: result.version, queued: false });
          put.push({ id, kind, version: result.version, blob });
        } else if (entry?.queued) {
          // Already on the server (a retry whose first answer was lost): the pull brings it.
          entries.delete(id);
        }
      });
      uploaded += batch.length;
      await cache.write({ put, dequeue: batch.map(({ id }) => id) });
      notify();
    }
    return uploaded;
  }

  /** Uploads the queue; one upload at a time, so nothing is ever sent twice concurrently. */
  function flushQueue(): Promise<number> {
    if (flushing === null) {
      flushing = uploadQueue().finally(() => {
        flushing = null;
      });
    }
    return flushing;
  }

  async function pullChanges(): Promise<{ received: number; skipped: number }> {
    const startedAt = epoch;
    const token = await requireToken();
    const key = await requireKey();
    let received = 0;
    let skipped = 0;
    let restarted = false;
    for (;;) {
      const page = await transport.pull(token, cursor);
      if (startedAt !== epoch) return { received, skipped };
      if (Number(page.meta.nextCursor) < Number(cursor) && !restarted) {
        // The server is behind this device's cursor (restored database): start over.
        restarted = true;
        const known = [...entries.entries()].filter(([, entry]) => !entry.queued);
        for (const [id] of known) entries.delete(id);
        cursor = '0';
        await cache.write({ remove: known.map(([id]) => id), cursor });
        continue;
      }
      const put: CachedRecord[] = [];
      const remove: string[] = [];
      const dequeue: string[] = [];
      for (const record of page.records) {
        const current = entries.get(record.id);
        if (current?.version != null && current.version >= record.version) continue;
        if (current?.queued) {
          queue.delete(record.id);
          dequeue.push(record.id);
        }
        received += 1;
        if (record.deleted || record.blob === null) {
          if (current !== undefined) {
            entries.delete(record.id);
            remove.push(record.id);
          }
          continue;
        }
        let opened: Awaited<ReturnType<typeof openRecord>>;
        const blob = fromBase64Url(record.blob);
        try {
          opened = await openRecord(key, record.id, record.kind, blob);
        } catch {
          skipped += 1;
          continue;
        }
        if (startedAt !== epoch) return { received, skipped };
        entries.set(record.id, { ...opened, version: record.version, queued: false });
        put.push({ id: record.id, kind: record.kind, version: record.version, blob });
      }
      cursor = page.meta.nextCursor;
      await cache.write({ put, remove, dequeue, cursor });
      notify();
      if (!page.meta.hasMore) return { received, skipped };
    }
  }

  async function runSync(): Promise<SyncSummary> {
    await open();
    const uploaded = await flushQueue();
    const { received, skipped } = await pullChanges();
    return { uploaded, received, skipped };
  }

  /** Sends changes that need the network and applies what the server accepted. */
  async function commit(changes: readonly Change[]): Promise<void> {
    if (!isOnline()) throw offline();
    await open();
    await flushQueue();
    const startedAt = epoch;
    const token = await requireToken();
    const key = await requireKey();
    const sealed = await Promise.all(changes.map((change) => seal(key, change)));
    for (const batch of chunk(sealed)) {
      const results = await transport.push(
        token,
        batch.map(({ operation }) => operation),
      );
      if (startedAt !== epoch) return;
      const put: CachedRecord[] = [];
      const remove: string[] = [];
      batch.forEach(({ change, bytes }, index) => {
        const result = results[index];
        if (change.op === 'delete') {
          entries.delete(change.id);
          remove.push(change.id);
          return;
        }
        if (!result?.applied || result.version === null || bytes === null) return;
        const { id } = change.record.value;
        const current = entries.get(id);
        if (current?.version != null && current.version > result.version) return;
        entries.set(id, {
          record: change.record,
          legacy: null,
          version: result.version,
          queued: false,
        });
        put.push({ id, kind: change.record.kind, version: result.version, blob: bytes });
      });
      await cache.write({ put, remove });
      notify();
    }
  }

  async function enqueue(records: readonly RecordValue[]): Promise<void> {
    const startedAt = epoch;
    const key = await requireKey();
    const sealed = await Promise.all(records.map((record) => sealRecord(key, record)));
    if (startedAt !== epoch) return;
    const queued = records.map((record, index) => {
      lastQueuedAt = Math.max(now(), lastQueuedAt + 1);
      return {
        id: record.value.id,
        kind: record.kind,
        blob: sealed[index] as Uint8Array,
        queuedAt: lastQueuedAt,
      };
    });
    await cache.write({ enqueue: queued });
    for (const [index, entry] of queued.entries()) {
      queue.set(entry.id, { kind: entry.kind, blob: entry.blob, queuedAt: entry.queuedAt });
      entries.set(entry.id, {
        record: records[index] as RecordValue,
        legacy: null,
        version: null,
        queued: true,
      });
    }
    notify();
  }

  function putItem(item: Item): Change {
    return { op: 'put', record: { kind: 'item', value: item } };
  }

  function putCategory(value: Category): Change {
    return { op: 'put', record: { kind: 'category', value } };
  }

  /** Version 1 tags, by id, with their names. */
  function legacyTags(): Map<string, string> {
    const tags = new Map<string, string>();
    for (const { record } of entries.values()) {
      if (record.kind === 'tag') tags.set(record.value.id, record.value.name);
    }
    return tags;
  }

  function discardedItems(): DiscardedItem[] {
    const tags = legacyTags();
    const discarded: DiscardedItem[] = [];
    for (const { record, legacy, queued } of entries.values()) {
      if (record.kind !== 'item' || legacy?.discarded !== true) continue;
      const tagNames = legacy.tagIds.flatMap((id) => tags.get(id) ?? []);
      discarded.push({ ...view(record.value, queued), tagNames });
    }
    return discarded.sort((a, b) => b.savedAt - a.savedAt);
  }

  return {
    open,

    sync() {
      if (syncing === null) {
        syncing = runSync().finally(() => {
          syncing = null;
        });
      }
      return syncing;
    },

    listItems,

    getItem(id) {
      const entry = entries.get(id);
      return entry?.record.kind === 'item' && entry.legacy?.discarded !== true
        ? view(entry.record.value, entry.queued)
        : null;
    },

    search(filters) {
      return searchItems(listItems(), filters);
    },

    async saveLink(input) {
      await open();
      const url = httpUrl(input.url);
      const key = urlKey(url);
      for (const { record, queued, legacy } of entries.values()) {
        if (record.kind === 'item' && legacy?.discarded !== true && sameLink(record.value, key)) {
          return { ...view(record.value, queued), alreadySaved: true };
        }
      }
      const at = now();
      const source = input.source ?? detectSource(url);
      const item = fitItem({
        id: newId(),
        url,
        source,
        type: detectItemType(source, url),
        preview: input.preview ?? null,
        content: input.content ?? null,
        thumbnail: input.thumbnail ?? null,
        categoryId: category(input.categoryId ?? null)?.id ?? null,
        customTitle: customTitle(input.title ?? null),
        note: '',
        starred: input.starred ?? false,
        read: false,
        readAt: null,
        savedAt: at,
        updatedAt: at,
      });
      const records: RecordValue[] = [{ kind: 'item', value: item }];
      let queued = !isOnline();
      if (!queued) {
        try {
          await commit(records.map((record) => ({ op: 'create', record })));
        } catch (error) {
          if (!canQueueAfter(error)) throw error;
          queued = true;
        }
      }
      if (queued) await enqueue(records);
      return { ...view(item, queued), alreadySaved: false };
    },

    async setReadResult(id, result) {
      const { value } = requireEntry(id, 'item');
      const canonicalUrl = result.canonicalUrl ?? value.canonicalUrl;
      const source = result.source ?? value.source;
      const item = fitItem({
        ...value,
        source,
        type: detectItemType(source, canonicalUrl ?? value.url),
        ...(canonicalUrl === undefined ? {} : { canonicalUrl }),
        preview: result.preview,
        content: result.content,
        thumbnail: result.thumbnail === undefined ? value.thumbnail : result.thumbnail,
        updatedAt: now(),
      });
      await commit([putItem(item)]);
    },

    async classify(id, change) {
      const { value } = requireEntry(id, 'item');
      const item: Item = {
        ...value,
        categoryId:
          change.categoryId === undefined
            ? value.categoryId
            : (category(change.categoryId)?.id ?? null),
        starred: change.starred === undefined ? value.starred : change.starred,
        updatedAt: now(),
      };
      await commit([putItem(item)]);
    },

    async editItem(id, edit) {
      const { value } = requireEntry(id, 'item');
      const item = fitItem({
        ...value,
        customTitle: edit.title === undefined ? value.customTitle : customTitle(edit.title),
        note: edit.note === undefined ? value.note : noteText(edit.note),
        updatedAt: now(),
      });
      await commit([putItem(item)]);
    },

    async setRead(id, read) {
      const { value: before } = requireEntry(id, 'item');
      const at = now();
      await commit([putItem({ ...before, read, readAt: read ? at : null, updatedAt: at })]);
      return async () => {
        const current = requireEntry(id, 'item').value;
        await commit([
          putItem({ ...current, read: before.read, readAt: before.readAt, updatedAt: now() }),
        ]);
      };
    },

    async deleteItem(id) {
      const { value: before } = requireEntry(id, 'item');
      await commit([{ op: 'delete', id, kind: 'item' }]);
      return async () => {
        await commit([putItem({ ...before, updatedAt: now() })]);
      };
    },

    listCategories() {
      const counts = new Map<string, number>();
      for (const item of listItems()) {
        if (item.category !== null) {
          counts.set(item.category.id, (counts.get(item.category.id) ?? 0) + 1);
        }
      }
      return valuesOf('category')
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
        .map((value) => ({
          ...value,
          parentId: parentOf(value),
          count: counts.get(value.id) ?? 0,
        }));
    },

    async createCategory(name, options = {}) {
      await open();
      const at = now();
      const parentId = requireParent(options.parentId);
      if (options.view !== undefined && !CATEGORY_VIEWS.includes(options.view)) {
        throw new SyncError('INVALID_INPUT', 'Unknown view');
      }
      const orders = valuesOf('category')
        .filter((value) => parentOf(value) === parentId)
        .map(({ order }) => order);
      const value: Category = {
        id: newId(),
        name: categoryName(name),
        parentId,
        view: options.view ?? 'list',
        order: orders.length === 0 ? 0 : Math.max(...orders) + 1,
        createdAt: at,
        updatedAt: at,
      };
      await commit([{ op: 'create', record: { kind: 'category', value } }]);
      return value;
    },

    async renameCategory(id, name) {
      const { value } = requireEntry(id, 'category');
      await commit([putCategory({ ...value, name: categoryName(name), updatedAt: now() })]);
    },

    async setCategoryView(id, mode) {
      const { value } = requireEntry(id, 'category');
      if (!CATEGORY_VIEWS.includes(mode)) throw new SyncError('INVALID_INPUT', 'Unknown view');
      await commit([putCategory({ ...value, view: mode, updatedAt: now() })]);
    },

    async moveCategory(id, parentId) {
      const { value } = requireEntry(id, 'category');
      const parent = requireParent(parentId, id);
      if (parent !== null && valuesOf('category').some((other) => parentOf(other) === id)) {
        throw new SyncError('INVALID_INPUT', 'A category with subcategories cannot become one');
      }
      const siblings = valuesOf('category').filter((other) => parentOf(other) === parent);
      const order =
        siblings.length === 0 ? 0 : Math.max(...siblings.map((other) => other.order)) + 1;
      await commit([putCategory({ ...value, parentId: parent, order, updatedAt: now() })]);
    },

    async deleteCategory(id) {
      requireEntry(id, 'category');
      const at = now();
      // Everything that hangs from it goes too, by the stored parent: a subcategory is never
      // left behind pointing at a category that no longer exists.
      const doomed = new Set([id]);
      for (const other of valuesOf('category')) {
        if (other.parentId === id) doomed.add(other.id);
      }
      // Items first: if the connection drops halfway, nothing is left pointing nowhere.
      const moved = valuesOf('item').filter(
        (item) => item.categoryId !== null && doomed.has(item.categoryId),
      );
      const items = moved.map((item) => putItem({ ...item, categoryId: null, updatedAt: at }));
      const deletes = [...doomed]
        .reverse()
        .map((doomedId): Change => ({ op: 'delete', id: doomedId, kind: 'category' }));
      // What undo writes back: the categories as they were, parent first.
      const removed = [...doomed].flatMap((doomedId) => category(doomedId) ?? []);
      await commit([...items, ...deletes]);
      return async () => {
        // New records, never the old versions. Categories first, so no item points nowhere.
        const restored = removed.map((value) => putCategory({ ...value, updatedAt: now() }));
        // An item deleted or placed elsewhere since stays as the person left it.
        const back = moved.flatMap((before) => {
          const entry = entries.get(before.id);
          if (entry?.record.kind !== 'item' || entry.legacy?.discarded === true) return [];
          const current = entry.record.value;
          if (current.categoryId !== null) return [];
          return putItem({ ...current, categoryId: before.categoryId, updatedAt: now() });
        });
        await commit([...restored, ...back]);
      };
    },

    async reorderCategories(ids) {
      const current = valuesOf('category');
      const first = ids[0] === undefined ? null : requireEntry(ids[0], 'category').value;
      const parent = first === null ? null : parentOf(first);
      const siblings = new Set(
        current.filter((value) => parentOf(value) === parent).map(({ id }) => id),
      );
      if (
        ids.length !== siblings.size ||
        new Set(ids).size !== ids.length ||
        !ids.every((id) => siblings.has(id))
      ) {
        throw new SyncError(
          'INVALID_INPUT',
          'The new order must list every category of a level once',
        );
      }
      const at = now();
      const changes: Change[] = [];
      ids.forEach((id, order) => {
        const value = requireEntry(id, 'category').value;
        if (value.order !== order) changes.push(putCategory({ ...value, order, updatedAt: at }));
      });
      if (changes.length > 0) await commit(changes);
    },

    async migrate() {
      await open();
      const tags = legacyTags();
      const legacyItems = [...entries.values()].filter(
        (entry) => entry.record.kind === 'item' && entry.legacy !== null && !entry.legacy.discarded,
      );
      const discarded = discardedItems();
      // Tags a discarded item still refers to stay until it is deleted: its names are the only
      // copy and the warning before deleting must be able to show them.
      const kept = new Set(
        [...entries.values()].flatMap(({ legacy }) => (legacy?.discarded ? legacy.tagIds : [])),
      );
      const changes: Change[] = [];
      for (const { record, legacy } of legacyItems) {
        if (record.kind !== 'item' || legacy === null) continue;
        const migrated = fitItem({ ...migrateItem(record.value, legacy, tags), updatedAt: now() });
        changes.push(putItem(migrated));
      }
      const tagsToDelete = [...tags.keys()].filter((tagId) => !kept.has(tagId));
      // Tags last: if the connection drops, the next run still finds their names.
      for (const tagId of tagsToDelete) changes.push({ op: 'delete', id: tagId, kind: 'tag' });
      if (changes.length > 0) await commit(changes);
      return { migrated: legacyItems.length, tagsDeleted: tagsToDelete.length, discarded };
    },

    listDiscarded: discardedItems,

    async deleteDiscarded() {
      await open();
      const doomed = discardedItems();
      const changes: Change[] = doomed.map(({ id }): Change => ({
        op: 'delete',
        id,
        kind: 'item',
      }));
      // Tags that an item still waiting to be migrated uses stay: `migrate` needs their names.
      const needed = new Set(
        [...entries.values()].flatMap(({ legacy }) =>
          legacy !== null && !legacy.discarded ? legacy.tagIds : [],
        ),
      );
      for (const tagId of legacyTags().keys()) {
        if (!needed.has(tagId)) changes.push({ op: 'delete', id: tagId, kind: 'tag' });
      }
      if (changes.length > 0) await commit(changes);
      return doomed.length;
    },

    pendingUploads() {
      return queue.size;
    },

    async clear() {
      epoch += 1;
      entries.clear();
      queue.clear();
      cursor = '0';
      opened = null;
      try {
        await cache.clear();
      } finally {
        notify();
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
