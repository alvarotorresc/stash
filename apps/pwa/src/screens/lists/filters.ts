import type { Category, Item, ItemType } from '../../lib/service';
import { filterItems } from '../../lib/views';

/** What the filter row holds. The category and the subcategory are only used by the full list. */
export interface ListFilter {
  unseen: boolean;
  starred: boolean;
  type: ItemType | 'all';
  categoryId?: string;
  subcategoryId?: string;
}

export const NO_FILTER: ListFilter = { unseen: false, starred: false, type: 'all' };

/** How many filters are on (the unseen, star, type and category choices). */
export function activeFilters(filter: ListFilter, { category = false } = {}): number {
  return (
    Number(filter.unseen) +
    Number(filter.starred) +
    Number(filter.type !== 'all') +
    Number(category && !!(filter.categoryId || filter.subcategoryId))
  );
}

/** Same string for the same choices: a change in it resets what the list keeps in place. */
export function signature(filter: ListFilter): string {
  return [
    filter.unseen,
    filter.starred,
    filter.type,
    filter.categoryId ?? '',
    filter.subcategoryId ?? '',
  ].join('|');
}

/** The items that pass every choice but seen/unseen, in the order of the lists. */
export function baseItems(
  items: readonly Item[],
  categories: readonly Category[],
  filter: ListFilter,
  query = '',
  scope: { categoryId?: string; subcategoryId?: string } = {},
): Item[] {
  return filterItems(items, categories, {
    categoryId: scope.categoryId ?? filter.categoryId,
    subcategoryId: scope.subcategoryId ?? filter.subcategoryId,
    starred: filter.starred,
    type: filter.type,
    query,
  });
}

/**
 * The seen/unseen choice on top of `base`. With only the unseen on, an item that was marked seen
 * while it was showing stays (`kept`) until the filter changes, so the list does not move
 * under the finger.
 */
export function applyUnseen(base: readonly Item[], unseen: boolean, kept: ReadonlySet<string>) {
  return unseen ? base.filter((item) => !item.read || kept.has(item.id)) : [...base];
}

/** Ids that were unseen and showing before, and are now seen and still passing the other filters. */
export function newlySeen(previousUnseen: ReadonlySet<string>, base: readonly Item[]): string[] {
  return base.filter((item) => item.read && previousUnseen.has(item.id)).map((item) => item.id);
}

const WORDS = ['', 'este filtro', 'los dos a la vez', 'los tres a la vez', 'los cuatro a la vez'];

/** "este filtro", "los dos a la vez"... for the sentence of the empty state. */
export function filtersPhrase(count: number): string {
  return WORDS[Math.min(count, WORDS.length - 1)] ?? WORDS[1] ?? '';
}

export function placedCount(count: number): string {
  return count === 1 ? 'hay 1 por colocar' : `hay ${count} por colocar`;
}
