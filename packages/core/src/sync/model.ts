/**
 * Domain model of what Stash keeps: items (saved links) and categories. Each one is a record
 * encrypted on the device; the server only sees its id, kind and version.
 *
 * Items point to their category by id, so renaming one is a single record change. A reference
 * to a category that no longer exists reads as unclassified (the inbox: no category).
 */
import { SyncError } from './errors';

export const SOURCES = ['web', 'x', 'reddit', 'instagram', 'tiktok'] as const;
export type Source = (typeof SOURCES)[number];

/** What a link is, worked out from where it comes from and its address; never edited by hand. */
export const ITEM_TYPES = ['reel', 'video', 'post', 'article'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** How a category shows its items. */
export const CATEGORY_VIEWS = ['list', 'photos'] as const;
export type CategoryViewMode = (typeof CATEGORY_VIEWS)[number];

/** What kind of readable content was extracted; `none` means preview only. */
export const CONTENT_KINDS = ['article', 'post', 'tweet', 'none'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const THUMBNAIL_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export type ThumbnailType = (typeof THUMBNAIL_TYPES)[number];

/** Preview of a link, from its meta tags. Every field may be missing. */
export interface ItemPreview {
  readonly title: string | null;
  readonly description: string | null;
  readonly siteName: string | null;
  readonly author: string | null;
  /** Remote image URL, only to download it through the proxy; never load it directly. */
  readonly imageUrl: string | null;
  readonly publishedAt: string | null;
}

/** Content read on the device. `html` is already sanitised; `text` is for search. */
export interface ItemContent {
  readonly kind: ContentKind;
  readonly html?: string;
  readonly text: string;
}

/** Compressed thumbnail, kept encrypted with the item. */
export interface Thumbnail {
  readonly type: ThumbnailType;
  readonly bytes: Uint8Array;
}

export interface Item {
  readonly id: string;
  readonly url: string;
  /**
   * The link the page really lives at, when reading it showed another one (a TikTok short link
   * leads to the video's own address). Only for recognizing the same link saved again.
   */
  readonly canonicalUrl?: string;
  readonly source: Source;
  /** Worked out from `source` and the address (`detectItemType`), and kept up to date by reads. */
  readonly type: ItemType;
  /** Null until the link has been read (for example while it waits in the offline queue). */
  readonly preview: ItemPreview | null;
  readonly content: ItemContent | null;
  readonly thumbnail: Thumbnail | null;
  /** A category or a subcategory; null means the item is in the inbox. */
  readonly categoryId: string | null;
  /**
   * The title the user typed, or null to show the preview's. It lives apart from
   * `preview.title` so that reading the link again refreshes the preview without overwriting an
   * edit, and apart from the displayed title (`ItemView.title`) so that a view is never
   * mistaken for an edit.
   */
  readonly customTitle: string | null;
  /** The user's own text; empty by default. */
  readonly note: string;
  readonly starred: boolean;
  readonly read: boolean;
  /** When it was marked read (milliseconds since the epoch); null while unread. */
  readonly readAt: number | null;
  /** Milliseconds since the epoch. */
  readonly savedAt: number;
  readonly updatedAt: number;
}

export interface Category {
  readonly id: string;
  readonly name: string;
  /** Null for a top-level category, or the id of a top-level one: there is a single level. */
  readonly parentId: string | null;
  readonly view: CategoryViewMode;
  /** Position among its siblings: lower comes first. */
  readonly order: number;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export type RecordValue =
  | { readonly kind: 'item'; readonly value: Item }
  | { readonly kind: 'category'; readonly value: Category };

export const MAX_URL_LENGTH = 2048;
export const MAX_CATEGORY_NAME_LENGTH = 60;
export const MAX_TITLE_LENGTH = 300;
export const MAX_NOTE_LENGTH = 5000;

/** Trims, normalises to NFC and collapses runs of whitespace. */
function cleanName(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function validName(value: string, max: number, what: string): string {
  const name = cleanName(value);
  if (name.length === 0) throw new SyncError('INVALID_INPUT', `The ${what} needs a name`);
  if ([...name].length > max) {
    throw new SyncError('INVALID_INPUT', `The ${what} name is longer than ${max} characters`);
  }
  return name;
}

export function categoryName(value: string): string {
  return validName(value, MAX_CATEGORY_NAME_LENGTH, 'category');
}

/** A title typed by the user: cleaned, or null when empty (the preview's title shows again). */
export function customTitle(value: string | null): string | null {
  if (value === null) return null;
  const title = cleanName(value);
  if (title.length === 0) return null;
  if ([...title].length > MAX_TITLE_LENGTH) {
    throw new SyncError('INVALID_INPUT', `The title is longer than ${MAX_TITLE_LENGTH} characters`);
  }
  return title;
}

/** A note typed by the user: kept as written, except for line endings. */
export function noteText(value: string): string {
  const note = value.normalize('NFC').replace(/\r\n?/g, '\n');
  if ([...note].length > MAX_NOTE_LENGTH) {
    throw new SyncError('INVALID_INPUT', `The note is longer than ${MAX_NOTE_LENGTH} characters`);
  }
  return note;
}

/** The value as an absolute http(s) URL, or an `INVALID_INPUT` error. */
export function httpUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new SyncError('INVALID_INPUT', 'Only web links can be saved');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SyncError('INVALID_INPUT', 'Only web links can be saved');
  }
  if (url.href.length > MAX_URL_LENGTH)
    throw new SyncError('INVALID_INPUT', 'The link is too long');
  return url.href;
}

/** Where a link comes from, by its host. Anything unknown is `web`. */
export function detectSource(url: string): Source {
  const host = new URL(url).hostname.toLowerCase().replace(/^(www|mobile|m|old)\./, '');
  if (host === 'x.com' || host === 'twitter.com') return 'x';
  if (host === 'reddit.com' || host === 'redd.it') return 'reddit';
  if (host === 'instagram.com') return 'instagram';
  // Subdomains included: `vm.tiktok.com` and `vt.tiktok.com` are its short links.
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok';
  return 'web';
}

/**
 * What a link is. Instagram: `/reel/` is a reel, `/tv/` a video, anything else a post. TikTok is
 * a video. X and Reddit are posts. On the web, the known video sites are videos and everything
 * else is an article. There is no "thread": it cannot be told from the link.
 */
export function detectItemType(source: Source, url: string): ItemType {
  switch (source) {
    case 'tiktok':
      return 'video';
    case 'x':
    case 'reddit':
      return 'post';
    case 'instagram': {
      const first = new URL(url).pathname.split('/').filter(Boolean)[0];
      if (first === 'reel' || first === 'reels') return 'reel';
      return first === 'tv' ? 'video' : 'post';
    }
    case 'web': {
      const host = new URL(url).hostname.toLowerCase().replace(/^(www|m)\./, '');
      return VIDEO_HOSTS.has(host) ? 'video' : 'article';
    }
  }
}

const VIDEO_HOSTS: ReadonlySet<string> = new Set([
  'youtube.com',
  'youtu.be',
  'vimeo.com',
  'dailymotion.com',
  'twitch.tv',
]);

/** Title to show: the one the user typed, the preview's, or the URL until the link is read. */
export function itemTitle(item: Pick<Item, 'customTitle' | 'preview' | 'url'>): string {
  return item.customTitle?.trim() || item.preview?.title?.trim() || item.url;
}

// Parsing of decrypted records. They were encrypted by a device of the same account, so they
// are authentic, but they may come from another version of the app: anything unexpected is
// rejected as a whole instead of half-read.

export type Json = Record<string, unknown>;

export function invalidRecord(): Error {
  return new Error('Record does not match the model');
}

export function str(value: unknown): string {
  if (typeof value !== 'string') throw invalidRecord();
  return value;
}

export function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : str(value);
}

export function num(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalidRecord();
  return value;
}

function bool(value: unknown): boolean {
  if (typeof value !== 'boolean') throw invalidRecord();
  return value;
}

export function oneOf<T extends string>(values: readonly T[], value: unknown): T {
  if (typeof value !== 'string' || !(values as readonly string[]).includes(value)) {
    throw invalidRecord();
  }
  return value as T;
}

function obj(value: unknown): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalidRecord();
  return value as Json;
}

function parsePreview(value: unknown): ItemPreview | null {
  if (value === null || value === undefined) return null;
  const p = obj(value);
  return {
    title: strOrNull(p.title),
    description: strOrNull(p.description),
    siteName: strOrNull(p.siteName),
    author: strOrNull(p.author),
    imageUrl: strOrNull(p.imageUrl),
    publishedAt: strOrNull(p.publishedAt),
  };
}

function parseContent(value: unknown): ItemContent | null {
  if (value === null || value === undefined) return null;
  const c = obj(value);
  const kind = oneOf(CONTENT_KINDS, c.kind);
  const text = str(c.text);
  return c.html === undefined ? { kind, text } : { kind, html: str(c.html), text };
}

/** The fields an item has in every schema version: all but the ones that changed in version 2. */
export function parseItemBase(id: string, json: Json, thumbnail: Thumbnail | null) {
  return {
    id,
    url: str(json.url),
    ...(json.canonicalUrl == null ? {} : { canonicalUrl: str(json.canonicalUrl) }),
    source: oneOf(SOURCES, json.source),
    preview: parsePreview(json.preview),
    content: parseContent(json.content),
    thumbnail,
    categoryId: strOrNull(json.categoryId),
    savedAt: num(json.savedAt),
    updatedAt: num(json.updatedAt),
  };
}

/** Fields that version 2 dropped: a version 2 record that still has them is not valid. */
const REMOVED_ITEM_FIELDS = ['status', 'statusChangedAt', 'priority', 'tagIds'] as const;

/** Item fields as stored inside a version 2 blob: everything but the id and the thumbnail bytes. */
export function parseItem(id: string, json: Json, thumbnail: Thumbnail | null): Item {
  if (REMOVED_ITEM_FIELDS.some((field) => json[field] !== undefined)) throw invalidRecord();
  const base = parseItemBase(id, json, thumbnail);
  const read = bool(json.read);
  const readAt = json.readAt == null ? null : num(json.readAt);
  if (!read && readAt !== null) throw invalidRecord();
  return {
    ...base,
    type: oneOf(ITEM_TYPES, json.type),
    customTitle: strOrNull(json.customTitle),
    note: str(json.note),
    starred: bool(json.starred),
    read,
    readAt,
  };
}

/** Category fields as stored inside a version 2 blob. */
export function parseCategory(id: string, json: Json): Category {
  const parentId = strOrNull(json.parentId);
  if (parentId === id) throw invalidRecord();
  return {
    id,
    name: str(json.name),
    parentId,
    view: oneOf(CATEGORY_VIEWS, json.view),
    order: num(json.order),
    createdAt: num(json.createdAt),
    updatedAt: num(json.updatedAt),
  };
}

export function parseThumbnailType(value: unknown): ThumbnailType {
  return oneOf(THUMBNAIL_TYPES, value);
}
