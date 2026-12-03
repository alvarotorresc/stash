/**
 * Records written by schema version 1, which this version still reads: items with a status, a
 * priority and tags, categories without a parent, and tag records.
 *
 * A version 1 record is read into the current shape right away, so lists and search work before
 * anything has been rewritten. What the current shape cannot hold (the tags, whether the item
 * was discarded) travels next to it as `LegacyItem`, and `migrateItem` uses it to write the item
 * again as version 2.
 */
import {
  MAX_NOTE_LENGTH,
  detectItemType,
  invalidRecord,
  num,
  oneOf,
  parseItemBase,
  str,
  type Category,
  type Item,
  type Json,
  type Thumbnail,
} from './model';

const PRIORITIES = ['high', 'medium', 'low'] as const;
const STATUSES = ['pending', 'read', 'discarded'] as const;

/** A tag as version 1 stored it. Tags no longer exist: only the migration reads their names. */
export interface LegacyTag {
  readonly id: string;
  readonly name: string;
}

/** What a version 1 item had that the current item does not. */
export interface LegacyItem {
  readonly tagIds: readonly string[];
  readonly discarded: boolean;
}

export function parseLegacyItem(
  id: string,
  json: Json,
  thumbnail: Thumbnail | null,
): { item: Item; legacy: LegacyItem } {
  const priority = json.priority ?? null;
  if (priority !== null) oneOf(PRIORITIES, priority);
  if (!Array.isArray(json.tagIds)) throw invalidRecord();
  const status = oneOf(STATUSES, json.status);
  const base = parseItemBase(id, json, thumbnail);
  const read = status === 'read';
  const changedAt = json.statusChangedAt == null ? null : num(json.statusChangedAt);
  return {
    item: {
      ...base,
      type: detectItemType(base.source, base.canonicalUrl ?? base.url),
      customTitle: null,
      note: '',
      starred: priority === 'high',
      read,
      readAt: read ? changedAt : null,
    },
    legacy: { tagIds: json.tagIds.map(str), discarded: status === 'discarded' },
  };
}

export function parseLegacyCategory(id: string, json: Json): Category {
  return {
    id,
    name: str(json.name),
    parentId: null,
    view: 'list',
    order: num(json.order),
    createdAt: num(json.createdAt),
    updatedAt: num(json.updatedAt),
  };
}

export function parseLegacyTag(id: string, json: Json): LegacyTag {
  return { id, name: str(json.name) };
}

/** The note line that keeps an item's tags: "Etiquetas: a, b". Empty when it had none. */
export function tagsLine(names: readonly string[]): string {
  return names.length === 0 ? '' : `Etiquetas: ${names.join(', ')}`;
}

/**
 * The version 2 item for a version 1 one. The tags go into the note as a line, so nothing is lost
 * and search still finds them. Tags that no longer exist are skipped. The same input always gives
 * the same output, so two devices migrating the same item write the same record.
 */
export function migrateItem(
  item: Item,
  legacy: LegacyItem,
  tags: ReadonlyMap<string, string>,
): Item {
  const names = [...new Set(legacy.tagIds.map((id) => tags.get(id)))].filter(
    (name): name is string => name !== undefined,
  );
  const line = tagsLine(names);
  const note = [item.note, line].filter(Boolean).join('\n');
  return { ...item, note: [...note].slice(0, MAX_NOTE_LENGTH).join('') };
}
