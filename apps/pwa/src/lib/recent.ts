/**
 * The categories the user placed something in lately. It is kept on this device only (it is a
 * convenience, not data worth encrypting and syncing), and it never holds more than a few ids.
 */
const KEY = 'stash.recent-destinations';
const MAX = 8;

/** The history, newest first. Anything unreadable counts as empty. */
export function loadRecent(storage: Pick<Storage, 'getItem'> = localStorage): string[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

/** The history with `id` first and without repeats. Pure. */
export function withRecent(history: readonly string[], id: string): string[] {
  return [id, ...history.filter((entry) => entry !== id)].slice(0, MAX);
}

/** Saves the history; if the browser refuses (private mode, full), nothing is lost but the hint. */
export function saveRecent(
  history: readonly string[],
  storage: Pick<Storage, 'setItem'> = localStorage,
) {
  try {
    storage.setItem(KEY, JSON.stringify(history));
  } catch {
    // Only a hint: ignore.
  }
}
