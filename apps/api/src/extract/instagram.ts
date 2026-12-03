/**
 * Instagram posts through the public embed page (`/p/<code>/embed/captioned/`), the one Instagram
 * serves to servers: the post page itself answers 429 or the login. The embed carries the full
 * caption, the author and the image.
 *
 * The page is read here and handed to the device as a small document with Open Graph tags, which
 * the reader already understands, so the client treats it like any other preview. Nothing is
 * stored or logged. The embed is not a documented interface: anything unexpected is "no preview"
 * and the client keeps the plain link.
 */

import type { FetchedDocument } from '@stash/core/extract';

const POST_KINDS = new Set(['p', 'reel', 'reels', 'tv']);
const POST_CODE = /^[A-Za-z0-9_-]{5,40}$/;
const ACCOUNT = /^[A-Za-z0-9._]{1,30}$/;

/** Longest title taken from the first line of the caption. */
const MAX_TITLE = 120;
/** Hosts the preview image may come from: Instagram's own CDNs and nobody else. */
const IMAGE_DOMAINS = ['cdninstagram.com', 'fbcdn.net'];

export interface InstagramPost {
  code: string;
}

/**
 * Shortcode of a post, from `/p/`, `/reel/`, `/reels/` or `/tv/` (also under an account,
 * `/<account>/p/<code>/`). Everything else, such as a profile or a story, is not a post.
 */
export function instagramPost(url: URL): InstagramPost | null {
  const segments = url.pathname.split('/').filter(Boolean);
  const [first, second, third] = segments;
  if (first && second && POST_KINDS.has(first) && POST_CODE.test(second)) return { code: second };
  if (first && ACCOUNT.test(first) && second && third && POST_KINDS.has(second)) {
    return POST_CODE.test(third) ? { code: third } : null;
  }
  return null;
}

/** The embed page, rebuilt from the code alone: no query, so no share tracking leaves with it. */
export function instagramEmbedUrl(post: InstagramPost): URL {
  return new URL(`https://www.instagram.com/p/${post.code}/embed/captioned/`);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g,
    (all, dec, hex, name) => {
      if (name) return NAMED_ENTITIES[name] ?? all;
      const point = dec ? Number(dec) : parseInt(hex, 16);
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : '';
    },
  );
}

function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag);
  return match?.[1] === undefined ? null : decodeEntities(match[1]);
}

/** Text of the caption block: line breaks kept, the author's name and the comments link dropped. */
function readCaption(html: string): string {
  const start = html.indexOf('class="Caption"');
  if (start === -1) return '';
  const open = html.indexOf('>', start);
  if (open === -1) return '';
  let end = html.indexOf('class="CaptionComments"', open);
  if (end === -1) end = html.indexOf('class="Footer"', open);
  if (end === -1) end = html.length;
  const block = html
    .slice(open + 1, end)
    .replace(/<a\b[^>]*class="CaptionUsername"[^>]*>[\s\S]*?<\/a>/i, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>?/g, '');
  return decodeEntities(block)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function readAuthor(html: string): string | null {
  const owner = /class="CaptionUsername"[^>]*>([^<]{1,64})</i.exec(html)?.[1];
  const header = /class="UsernameText"[^>]*>([^<]{1,64})</i.exec(html)?.[1];
  const name = decodeEntities(owner ?? header ?? '').trim();
  return ACCOUNT.test(name) ? name : null;
}

function readImage(html: string): string | null {
  const tag = /<img\b[^>]*class="EmbeddedMediaImage"[^>]*>/i.exec(html)?.[0];
  const src = tag ? attribute(tag, 'src') : null;
  if (!src) return null;
  try {
    const url = new URL(src);
    const host = url.hostname.toLowerCase();
    const trusted = IMAGE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
    return url.protocol === 'https:' && url.port === '' && trusted ? url.href : null;
  } catch {
    return null;
  }
}

function firstLine(caption: string): string {
  const line = caption.split('\n').find((candidate) => candidate.trim() !== '') ?? '';
  const chars = Array.from(line);
  return chars.length <= MAX_TITLE ? line : `${chars.slice(0, MAX_TITLE - 1).join('')}…`;
}

/** Spanish fallback title, for a post without caption: «Reel de @user», «Post de @user». */
export function fallbackTitle(author: string | null, finalUrl: string): string {
  if (!author) return 'Publicación de Instagram';
  const kind = /^\/(?:reels?|tv)\//.test(new URL(finalUrl).pathname) ? 'Reel' : 'Post';
  return `${kind} de @${author}`;
}

/**
 * Turns an embed page into the document the reader parses: Open Graph tags with the title (first
 * line of the caption), the full caption as description, the author and the image. Null when the
 * page is not an embed of a post (login page, error page, other markup).
 */
export function embedToPreview(html: string, finalUrl: string): FetchedDocument | null {
  if (!html.includes('class="Embed"')) return null;
  const author = readAuthor(html);
  const caption = readCaption(html);
  const image = readImage(html);
  if (!caption && !author) return null;

  const isVideo =
    html.includes('data-media-type="GraphVideo"') ||
    /^\/(?:reels?|tv)\//.test(new URL(finalUrl).pathname);
  const title = caption ? firstLine(caption) : fallbackTitle(author, finalUrl);
  const tags: Array<[string, string]> = [
    ['og:site_name', 'Instagram'],
    ['og:type', isVideo ? 'video.other' : 'article'],
    ['og:title', title],
  ];
  if (caption) tags.push(['og:description', caption]);
  if (author) tags.push(['author', `@${author}`]);
  if (image) tags.push(['og:image', image]);

  const meta = tags
    .map(
      ([key, value]) =>
        `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escapeAttribute(value)}">`,
    )
    .join('');
  return {
    url: finalUrl,
    contentType: 'text/html',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8">${meta}</head><body></body></html>`,
    truncated: false,
  };
}
