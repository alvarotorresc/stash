/**
 * Filters and search over the decrypted items, on the device: the server cannot read anything,
 * so this is the only place search can happen.
 */
import type { Category, Item, ItemType, Source } from './model';

/** An item ready to show: its category resolved, and whether it waits to upload. */
export interface ItemView extends Item {
  /** Title to show: the user's, the preview's, or the URL until the link has been read. */
  readonly title: string;
  /** The category or subcategory, or null in the inbox (also when its category was deleted). */
  readonly category: Category | null;
  /** Saved without connection, waiting to upload. */
  readonly queued: boolean;
}

export interface ItemFilters {
  /** Words to find in the title, note, URL, description, author or content. */
  readonly query?: string;
  readonly read?: boolean | 'all';
  readonly starred?: boolean | 'all';
  readonly type?: ItemType | 'all';
  readonly source?: Source | 'all';
  /** A category id, null for items in the inbox, or 'all'. */
  readonly categoryId?: string | null | 'all';
  /** Only the inbox (see `isUnclassified`). */
  readonly unclassified?: boolean;
}

export interface SearchResult {
  readonly item: ItemView;
  /** Text around the match when it is in the content and not in the title. */
  readonly snippet?: string;
}

/** The inbox is whatever has no category. */
export function isUnclassified(item: ItemView): boolean {
  return item.category === null;
}

/** Starred first, then newest first. */
export function byStarred(a: Item, b: Item): number {
  return Number(b.starred) - Number(a.starred) || b.savedAt - a.savedAt;
}

/** Lowercase, without accents, so "canción" matches "cancion". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

const SNIPPET_RADIUS = 60;

function snippetOf(text: string, folded: string, term: string): string | undefined {
  const at = folded.indexOf(term);
  if (at < 0) return undefined;
  // Folding removes combining marks only, so offsets stay close enough for a snippet.
  const start = Math.max(0, at - SNIPPET_RADIUS);
  const end = Math.min(text.length, at + term.length + SNIPPET_RADIUS);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

function matchesFilters(item: ItemView, filters: ItemFilters): boolean {
  const {
    read = 'all',
    starred = 'all',
    type = 'all',
    source = 'all',
    categoryId = 'all',
  } = filters;
  return (
    (read === 'all' || item.read === read) &&
    (starred === 'all' || item.starred === starred) &&
    (type === 'all' || item.type === type) &&
    (source === 'all' || item.source === source) &&
    (categoryId === 'all' || (item.category?.id ?? null) === categoryId) &&
    (filters.unclassified !== true || isUnclassified(item))
  );
}

/**
 * Items that pass every filter and contain every word of the query, starred first and newest
 * first within each group. A match in
 * the content but not in the title comes with a snippet.
 */
export function searchItems(items: readonly ItemView[], filters: ItemFilters = {}): SearchResult[] {
  const terms = foldText(filters.query ?? '')
    .split(/\s+/)
    .filter((term) => term.length > 0);
  const results: SearchResult[] = [];
  for (const item of items) {
    if (!matchesFilters(item, filters)) continue;
    if (terms.length === 0) {
      results.push({ item });
      continue;
    }
    const head = foldText(
      [
        item.title,
        item.url,
        item.preview?.description,
        item.preview?.author,
        item.preview?.siteName,
        item.note,
      ]
        .filter(Boolean)
        .join('\n'),
    );
    const body = item.content?.text ?? '';
    const foldedBody = foldText(body);
    if (!terms.every((term) => head.includes(term) || foldedBody.includes(term))) continue;
    const inTitle = terms.some((term) => foldText(item.title).includes(term));
    const bodyTerm = terms.find((term) => !head.includes(term)) ?? terms[0];
    const snippet =
      inTitle || bodyTerm === undefined ? undefined : snippetOf(body, foldedBody, bodyTerm);
    results.push(snippet === undefined ? { item } : { item, snippet });
  }
  return results.sort((a, b) => byStarred(a.item, b.item));
}
