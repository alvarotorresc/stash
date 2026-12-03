/**
 * From the synced model (`ItemView`) to what the screens show. Pure functions: the
 * real service passes in what they need, such as the thumbnail URL.
 */
import type { Category as SyncCategory, ItemView } from '@stash/core/sync';
import { KIND_LABELS, type Tone } from '@stash/ui';
import type { Category, Item, ItemDetail, ItemStatus } from '../service';

/** The most of the link's text the detail screen keeps. */
export const MAX_SUMMARY = 5000;
/** The most of the description a card keeps: the screen shows two lines of it. */
export const MAX_CARD_DESCRIPTION = 200;

const host = (url: URL) => url.hostname.replace(/^www\./, '');

/** The link as an http(s) URL, or null: only those may become an `href`. */
function webUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/**
 * The link to open. Saving only accepts http(s), but records also arrive from other
 * devices of the account: anything else never reaches an `href`.
 */
export function safeHref(value: string): string {
  return webUrl(value)?.href ?? 'about:blank';
}

/** Domain, subreddit or account, for example "r/askspain" or "@ana". */
export function originOf(item: Pick<ItemView, 'url' | 'source'>): string {
  const url = webUrl(item.url);
  if (!url) return '';
  const [first, second] = url.pathname.split('/').filter(Boolean);
  if (item.source === 'reddit' && first === 'r' && second) return `r/${second}`;
  if (item.source === 'x' && first && first !== 'i') return `@${first}`;
  if (item.source === 'tiktok' && first?.startsWith('@') && first.length > 1) return first;
  return host(url);
}

/** Placeholder tone for the thumbnail, stable for each item. */
export function toneOf(id: string): Tone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ((hash % 4) + 1) as Tone;
}

/** Cuts at `max` UTF-16 units with an ellipsis, without splitting a surrogate pair. */
function cap(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = max - 1;
  const last = text.charCodeAt(cut - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut -= 1;
  return `${text.slice(0, cut).trimEnd()}…`;
}

/** The description of a card: plain text on one line, cut short. The screen clamps it to two. */
export function cardDescription(description: string | null | undefined): string {
  return cap((description ?? '').replace(/\s+/g, ' ').trim(), MAX_CARD_DESCRIPTION);
}

/**
 * The text the link brings: the extracted text when there is any (a post, an article), else the
 * description (the caption of a reel). Plain text, line breaks kept, cut at `MAX_SUMMARY`.
 */
export function summaryOf(view: Pick<ItemView, 'content' | 'preview'>): string {
  const text = view.content?.text.trim();
  return cap(text || view.preview?.description?.trim() || '', MAX_SUMMARY);
}

function statusOf(view: ItemView): ItemStatus {
  if (view.queued) return 'queued';
  const { preview, content } = view;
  // Read, and nothing came back: not even a title.
  const empty = !preview?.title && !preview?.description && !content?.text;
  return preview !== null && empty ? 'unreadable' : 'ready';
}

export function toItem(view: ItemView, thumbnail?: string): Item {
  return {
    id: view.id,
    url: safeHref(view.url),
    title: view.title,
    customTitle: view.customTitle,
    source: view.source,
    origin: originOf(view),
    type: view.type,
    typeLabel: KIND_LABELS[view.type],
    description: cardDescription(view.preview?.description),
    starred: view.starred,
    // A category that no longer exists reads as the inbox.
    categoryId: view.category?.id ?? null,
    note: view.note,
    read: view.read,
    savedAt: view.savedAt,
    readAt: view.readAt,
    queued: view.queued,
    status: statusOf(view),
    thumbnail: thumbnail ? { src: thumbnail, tone: toneOf(view.id) } : { tone: toneOf(view.id) },
  };
}

export function toDetail(view: ItemView, thumbnail?: string): ItemDetail {
  return { ...toItem(view, thumbnail), summary: summaryOf(view) };
}

export function toCategory(view: SyncCategory): Category {
  return {
    id: view.id,
    name: view.name,
    parentId: view.parentId,
    view: view.view,
    order: view.order,
  };
}
