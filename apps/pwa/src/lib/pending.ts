import type { Category, Item } from './service';

export interface PendingView {
  /** Without a category (the inbox): shown first, in the amber strip. */
  unsorted: Item[];
  /** Important ones first, then the rest; empty groups are left out. */
  groups: { name: string; items: Item[] }[];
  total: number;
}

/** An item is classified once it has a category. */
export const isUnsorted = (item: Item) => item.categoryId === null;

/**
 * Unread items, with the important ones first. Inside a group, categories higher in the list
 * come first, and then the newest.
 */
export function groupPending(items: Item[], categories: Category[]): PendingView {
  const rank = new Map(categories.map((category, index) => [category.id, index]));
  const pending = items.filter((item) => !item.read);
  const newest = (a: Item, b: Item) => b.savedAt - a.savedAt;
  const byImportance = (a: Item, b: Item) =>
    (rank.get(a.categoryId ?? '') ?? Infinity) - (rank.get(b.categoryId ?? '') ?? Infinity) ||
    newest(a, b);

  const unsorted = pending.filter(isUnsorted).sort(newest);
  const sorted = pending.filter((item) => !isUnsorted(item));
  const groups = [
    { name: 'Importantes', items: sorted.filter((item) => item.starred).sort(byImportance) },
    { name: 'Resto', items: sorted.filter((item) => !item.starred).sort(byImportance) },
  ].filter((group) => group.items.length > 0);

  return { unsorted, groups, total: pending.length };
}
