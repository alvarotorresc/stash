/**
 * Views over the items and categories the screens already hold. Pure functions: they read, never
 * change, and give the same answer for the same input, so every screen counts and orders the same
 * way.
 */
import { foldText } from '@stash/core/sync';
import type { Category, CategoryViewMode, Item, ItemType } from './service';

/** Important first, then the most recently saved. */
export function byImportance(a: Item, b: Item): number {
  return Number(b.starred) - Number(a.starred) || b.savedAt - a.savedAt;
}

/** What has no category yet, the most recent first. */
export function inbox(items: readonly Item[]): Item[] {
  return items.filter((item) => item.categoryId === null).sort((a, b) => b.savedAt - a.savedAt);
}

export interface Counts {
  /** Saved items. */
  count: number;
  /** Items not seen yet (not marked read). */
  unseen: number;
}

export interface SubcategoryNode extends Counts {
  category: Category;
}

export interface CategoryNode extends Counts {
  category: Category;
  /** Items placed straight in this category, without a subcategory. */
  direct: Counts;
  subcategories: SubcategoryNode[];
}

const empty = (): Counts => ({ count: 0, unseen: 0 });

function add(counts: Counts, item: Item) {
  counts.count += 1;
  if (!item.read) counts.unseen += 1;
}

function byOrder(a: Category, b: Category): number {
  return a.order - b.order || a.name.localeCompare(b.name);
}

/**
 * The categories as a tree of one level, in their order, with how many items each holds and how
 * many are not seen yet. A category counts its own items plus the ones in its subcategories.
 * Items in the inbox, or pointing to a category that no longer exists, count nowhere. A
 * subcategory whose parent is missing is left out.
 */
export function categoryTree(
  categories: readonly Category[],
  items: readonly Item[],
): CategoryNode[] {
  const own = new Map<string, Counts>(categories.map((category) => [category.id, empty()]));
  for (const item of items) {
    const counts = item.categoryId === null ? undefined : own.get(item.categoryId);
    if (counts) add(counts, item);
  }
  const roots = categories.filter((category) => category.parentId === null).sort(byOrder);
  return roots.map((category) => {
    const direct = own.get(category.id) ?? empty();
    const subcategories = categories
      .filter((entry) => entry.parentId === category.id)
      .sort(byOrder)
      .map((entry): SubcategoryNode => ({ category: entry, ...(own.get(entry.id) ?? empty()) }));
    return {
      category,
      direct: { ...direct },
      subcategories,
      count: subcategories.reduce((sum, sub) => sum + sub.count, direct.count),
      unseen: subcategories.reduce((sum, sub) => sum + sub.unseen, direct.unseen),
    };
  });
}

export interface ItemFilter {
  /** A top-level category: includes what is in its subcategories. */
  categoryId?: string | null;
  /** A subcategory: only what is in it. */
  subcategoryId?: string | null;
  read?: 'all' | 'unread' | 'read';
  /** `true` keeps only the important ones; `false` or missing does not filter. */
  starred?: boolean;
  type?: ItemType | 'all';
  /** Words to find, ignoring case and accents, in the title, description, note, link and origin. */
  query?: string;
}

/**
 * The items that pass the filter, the important ones first and then the most recent. With both a
 * category and a subcategory, the subcategory must belong to the category.
 */
export function filterItems(
  items: readonly Item[],
  categories: readonly Category[],
  filter: ItemFilter = {},
): Item[] {
  const { categoryId, subcategoryId, read = 'all', starred = false, type = 'all' } = filter;
  const parentOf = new Map(categories.map((category) => [category.id, category.parentId]));
  const terms = foldText(filter.query ?? '')
    .split(/\s+/)
    .filter(Boolean);

  const inCategory = (item: Item) => {
    if (subcategoryId) {
      return (
        item.categoryId === subcategoryId &&
        (!categoryId || parentOf.get(subcategoryId) === categoryId)
      );
    }
    if (!categoryId) return true;
    return (
      item.categoryId !== null &&
      (item.categoryId === categoryId || parentOf.get(item.categoryId) === categoryId)
    );
  };
  const matches = (item: Item) => {
    if (terms.length === 0) return true;
    const text = foldText(
      [item.title, item.description, item.note, item.url, item.origin].join('\n'),
    );
    return terms.every((term) => text.includes(term));
  };

  return items
    .filter(
      (item) =>
        inCategory(item) &&
        (read === 'all' || item.read === (read === 'read')) &&
        (!starred || item.starred) &&
        (type === 'all' || item.type === type) &&
        matches(item),
    )
    .sort(byImportance);
}

/**
 * The destinations to offer first when placing: the categories (and subcategories) the user
 * placed something in most recently, newest first, without repeats. `recentIds` is that history,
 * newest first; ids that no longer exist are skipped.
 */
export function recentCategories(
  categories: readonly Category[],
  recentIds: readonly string[],
  limit = 3,
): Category[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const seen = new Set<string>();
  const result: Category[] = [];
  for (const id of recentIds) {
    const category = byId.get(id);
    if (!category || seen.has(id)) continue;
    seen.add(id);
    result.push(category);
    if (result.length === limit) break;
  }
  return result;
}

/** How a category's items are shown, with the default when nothing is known. */
export const viewOf = (category: Category | undefined): CategoryViewMode =>
  category?.view ?? 'list';
