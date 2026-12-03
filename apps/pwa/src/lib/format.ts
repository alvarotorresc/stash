import type { Item, Source } from './service';

export const SOURCE_LABELS: Record<Source, string> = {
  web: 'Web',
  x: 'X',
  reddit: 'Reddit',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};

/** "Reddit, r/askspain": the origin line of a row. */
export const originLabel = (item: Item) => `${SOURCE_LABELS[item.source]}, ${item.origin}`;

/** "5 dic.": short date in Spanish. */
export const shortDate = (date: Date) =>
  new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(date);

/** "n guardado" or "n guardados". */
export const savedCount = (count: number) => `${count} ${count === 1 ? 'guardado' : 'guardados'}`;

/** "hace 2 h", "ayer", "hace 3 d": how long ago, from `now`. Dates a week or older are short dates. */
export function timeAgo(timestamp: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - timestamp) / 60_000));
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} d`;
  return shortDate(new Date(timestamp));
}

/** Opens a saved link outside the app. A link that is not http(s) never gets here as an `href`. */
export function openOriginal(url: string): void {
  if (url !== 'about:blank') window.open(url, '_blank', 'noopener,noreferrer');
}
