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

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The text of a link without its title. When the title was taken from the first line of the text
 * (the caption of a reel), that line would show twice, so it is left out when shown. A title the
 * user typed never matches, so the text shows whole. The stored data is not touched.
 */
export function withoutTitle(text: string, item: Pick<Item, 'title' | 'customTitle'>): string {
  if (item.customTitle) return text;
  const clipped = /…\s*$/.test(item.title);
  const words = item.title.replace(/…\s*$/, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return text;
  const start = new RegExp(`^\\s*${words.map(escapeRegExp).join('\\s+')}`);
  const match = start.exec(text);
  if (!match) return text;
  let rest = text.slice(match[0].length);
  // A clipped title ends mid-line: the rest of that line goes with it.
  if (clipped)
    rest = rest.includes('\n') ? rest.slice(rest.indexOf('\n')) : rest.replace(/^\S+/, '');
  else if (!clipped && /^\S/.test(rest)) return text;
  return rest.replace(/^[\s,;:.\-–—·]+/, '');
}
