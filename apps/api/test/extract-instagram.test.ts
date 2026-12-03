import type { ExtractData, FetchedDocument } from '@stash/core/extract';
import { describe, expect, it } from 'vitest';
import {
  embedToPreview,
  fallbackTitle,
  instagramEmbedUrl,
  instagramPost,
} from '../src/extract/instagram';
import type { Fetcher } from '../src/extract/safe-fetch';
import { fakeFetch, hangingFetch, html, redirect } from './fake-fetch';
import { EMOJI_EMBED, NO_CAPTION_EMBED, PHOTO_EMBED, REEL_EMBED } from './instagram-fixtures';
import { app, postJson } from './routes-helpers';

const embed = (code: string) => `https://www.instagram.com/p/${code}/embed/captioned/`;

async function extractOk(fetch: Fetcher, url: string): Promise<ExtractData> {
  const res = await app({ fetch })('/api/extract', postJson({ url }));
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: ExtractData }).data;
}

async function errorCode(fetch: Fetcher, url: string): Promise<{ status: number; code: string }> {
  const res = await app({ fetch })('/api/extract', postJson({ url }));
  const body = (await res.json()) as { error: { code: string } };
  return { status: res.status, code: body.error.code };
}

function pageOf(data: ExtractData): FetchedDocument | null {
  if (data.kind !== 'instagram') throw new Error('not instagram');
  return data.page;
}

/** What the reader sees: the Open Graph tags of the synthetic document, decoded. */
function tagsOf(doc: FetchedDocument | null): Record<string, string> {
  expect(doc).not.toBeNull();
  const tags: Record<string, string> = {};
  for (const match of doc!.body.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)) {
    tags[match[1]!] = match[2]!
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  }
  return tags;
}

describe('instagramPost', () => {
  it.each([
    ['https://www.instagram.com/p/DYhqaremniv/', 'DYhqaremniv'],
    ['https://instagram.com/p/DYhqaremniv', 'DYhqaremniv'],
    [
      'https://m.instagram.com/p/DYhqaremniv/?igsh=abc123&utm_source=ig_web_copy_link',
      'DYhqaremniv',
    ],
    ['https://www.instagram.com/reel/DgNWTVJhPJX/?igsh=MWx', 'DgNWTVJhPJX'],
    ['https://www.instagram.com/reels/DgNWTVJhPJX/', 'DgNWTVJhPJX'],
    ['https://www.instagram.com/tv/BsOGulcndj-/', 'BsOGulcndj-'],
    ['https://www.instagram.com/nasa/p/DYhqaremniv/', 'DYhqaremniv'],
    ['https://www.instagram.com/nasa/reel/DgNWTVJhPJX/', 'DgNWTVJhPJX'],
    ['https://www.instagram.com./p/DYhqaremniv/', 'DYhqaremniv'],
    ['https://instagr.am/p/DYhqaremniv/', 'DYhqaremniv'],
    ['https://www.instagram.com/p/DYhqaremniv/#section', 'DYhqaremniv'],
  ])('should read the code of %s', (url, code) => {
    expect(instagramPost(new URL(url))).toEqual({ code });
  });

  it.each([
    'https://www.instagram.com/',
    'https://www.instagram.com/nasa/',
    'https://www.instagram.com/reels/',
    'https://www.instagram.com/stories/nasa/3900585303623760047/',
    'https://www.instagram.com/p/',
    'https://www.instagram.com/p/ab/',
    'https://www.instagram.com/p/DYhq%20aremniv/',
    'https://www.instagram.com/explore/tags/space/',
    'https://www.instagram.com/nasa/p/',
    'https://www.instagram.com/nasa/p/a$b/',
  ])('should not take %s for a post', (url) => {
    expect(instagramPost(new URL(url))).toBeNull();
  });

  it('should build the embed url from the code alone', () => {
    expect(instagramEmbedUrl({ code: 'DYhqaremniv' }).href).toBe(embed('DYhqaremniv'));
  });
});

describe('embedToPreview', () => {
  it('should read a photo post: author, full caption, title and image', () => {
    const tags = tagsOf(embedToPreview(PHOTO_EMBED, embed('DYhqaremniv')));

    expect(tags['author']).toBe('@nasa');
    expect(tags['og:site_name']).toBe('Instagram');
    expect(tags['og:type']).toBe('article');
    expect(tags['og:title']).toBe('What does the Milky Way look like from space?');
    expect(tags['og:description']).toBe(
      [
        'What does the Milky Way look like from space?',
        '',
        'This photo was taken by NASA astronaut Chris Williams on April 13, 2026, from a SpaceX Dragon spacecraft docked to the International Space Station. If you can find a dark enough sky, you may be able to see a similar view back on Earth!',
        '',
        'Credit: NASA/Chris Williams',
        '',
        '#NASA #Space #Stargazing',
      ].join('\n'),
    );
    // The signed query keeps its separators once the entities are decoded.
    const image = new URL(tags['og:image']!);
    expect(image.hostname).toBe('instagram.fsvq6-1.fna.fbcdn.net');
    expect(image.searchParams.get('oe')).toBe('6B173815');
    expect(image.searchParams.has('oh')).toBe(true);
  });

  it('should not put the name, the comments link or the avatar in the caption', () => {
    const tags = tagsOf(embedToPreview(PHOTO_EMBED, embed('DYhqaremniv')));

    expect(tags['og:description']).not.toMatch(/^nasa|comments|followers/);
    expect(tags['og:image']).not.toContain('cdninstagram.com');
  });

  it('should mark a reel as video and take the owner of the post in a collaboration', () => {
    const doc = embedToPreview(REEL_EMBED, embed('DgNWTVJhPJX'));
    const tags = tagsOf(doc);

    expect(tags['og:type']).toBe('video.other');
    expect(tags['author']).toBe('@astro_anil');
    expect(tags['og:title']).toMatch(/^Chez ISS -Season 2: Thanksgiving Reunion\./);
    expect(tags['og:image']).toContain('fbcdn.net');
    expect(doc?.contentType).toBe('text/html');
    expect(doc?.truncated).toBe(false);
  });

  it('should keep line breaks, emoji and decode entities', () => {
    const tags = tagsOf(embedToPreview(EMOJI_EMBED, embed('Dgdbk-uPdsS')));

    expect(tags['og:title']).toBe('A new day brings new possibilities 🌞');
    expect(tags['og:description']).toContain('A camera on the @ISS snapped this photo');
    expect(tags['og:description']).toContain('\n\n');
    expect(tags['og:description']).not.toMatch(/&#|&amp;|<|\u00a0/);
    expect(tags['og:description']?.endsWith('#NASA #Sunrise #Space')).toBe(true);
  });

  it('should keep the author and the image of a post without a caption', () => {
    const tags = tagsOf(embedToPreview(NO_CAPTION_EMBED, embed('DgaUFPNjysY')));

    expect(tags['author']).toBe('@nasa');
    expect(tags['og:title']).toBe('Post de @nasa');
    expect(tags['og:description']).toBeUndefined();
    expect(tags['og:image']).toContain('fbcdn.net');
  });

  it('should title a reel without caption as a reel in Spanish', () => {
    const page = REEL_EMBED.replace(
      /<div class="Caption">.*?<div class="CaptionComments">/s,
      '<div class="CaptionComments">',
    );
    const reel = 'https://www.instagram.com/reel/DgNWTVJhPJX/embed/captioned/';

    const tags = tagsOf(embedToPreview(page, reel));

    expect(tags['og:title']).toBe('Reel de @astro_anil');
    expect(tags['og:description']).toBeUndefined();
  });

  it('should fall back to a generic Spanish title without author', () => {
    expect(fallbackTitle(null, embed('x'))).toBe('Publicación de Instagram');
  });

  it('should cut a long first line at 120 characters', () => {
    const page = PHOTO_EMBED.replace(
      'What does the Milky Way look like from space?',
      'x'.repeat(300),
    );

    const title = tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:title']!;

    expect(Array.from(title)).toHaveLength(120);
    expect(title.endsWith('…')).toBe(true);
  });

  it('should skip empty leading lines for the title', () => {
    const page = PHOTO_EMBED.replace(
      'What does the Milky Way',
      '<br />  <br />Second What does the Milky Way',
    );

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:title']).toMatch(/^Second What/);
  });

  it('should escape everything it writes into the document', () => {
    const page = PHOTO_EMBED.replace(
      'What does the Milky Way look like from space?',
      '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; more',
    );

    const doc = embedToPreview(page, embed('DYhqaremniv'));

    expect(doc?.body).not.toContain('<script');
    expect(doc?.body.match(/<meta (?:property|name)=/g)).toHaveLength(6);
    expect(tagsOf(doc)['og:title']).toBe('"><script>alert(1)</script> & more');
  });

  it('should drop an image that is not on an Instagram CDN', () => {
    const page = PHOTO_EMBED.replace(
      /(EmbeddedMediaImage"[^>]*src=")https:\/\/[^/]+/,
      '$1https://evil.example.org',
    );

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:image']).toBeUndefined();
  });

  it.each([
    ['http://scontent.cdninstagram.com/a.jpg'],
    ['https://scontent.cdninstagram.com:8443/a.jpg'],
    ['https://cdninstagram.com.evil.example/a.jpg'],
    ['https://notfbcdn.net/a.jpg'],
    ['not a url'],
  ])('should drop the image %s', (src) => {
    const page = PHOTO_EMBED.replace(/(EmbeddedMediaImage"[^>]*src=")[^"]*/, `$1${src}`);

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:image']).toBeUndefined();
  });

  it('should accept the images of the cdninstagram.com domain', () => {
    const page = PHOTO_EMBED.replace(
      /(EmbeddedMediaImage"[^>]*src=")[^"]*/,
      '$1https://scontent-mad1-1.cdninstagram.com/v/a.jpg?oe=1',
    );

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:image']).toBe(
      'https://scontent-mad1-1.cdninstagram.com/v/a.jpg?oe=1',
    );
  });

  it('should have no image when the page has none', () => {
    const page = PHOTO_EMBED.replace(/<img[^>]*EmbeddedMediaImage[^>]*>/, '');

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:image']).toBeUndefined();
  });

  it.each([
    ['unexpected markup', '<html><body><h1>Something went wrong</h1></body></html>'],
    ['an empty page', ''],
    ['a login page', '<html><body><form action="/accounts/login/"></form></body></html>'],
    [
      'an embed with neither caption nor author',
      '<div class="Embed"><div class="Header"></div></div>',
    ],
  ])('should give no preview for %s', (_name, page) => {
    expect(embedToPreview(page, embed('DYhqaremniv'))).toBeNull();
  });

  it('should survive a truncated caption block', () => {
    const cut = PHOTO_EMBED.slice(0, PHOTO_EMBED.indexOf('Credit:'));

    expect(tagsOf(embedToPreview(cut, embed('DYhqaremniv')))['og:title']).toContain('Milky Way');
  });

  it('should survive entities that are not code points', () => {
    const page = PHOTO_EMBED.replace(
      'What does',
      '&#0; &#55357; &#1114112; &#x110000; &unknown; What does',
    );

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:title']).toBe(
      '&unknown; What does the Milky Way look like from space?',
    );
  });

  it('should read an embed without a closing comments block or footer', () => {
    const page =
      '<div class="Embed"><div class="Caption"><a class="CaptionUsername">nasa</a><br /><br />Hello';

    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['og:title']).toBe('Hello');
  });

  it('should ignore a caption block that never closes its tag', () => {
    expect(
      embedToPreview('<div class="Embed"><div class="Caption"', embed('DYhqaremniv')),
    ).toBeNull();
  });

  it('should reject an author that is not an account name', () => {
    const page = PHOTO_EMBED.replace(/(CaptionUsername"[^>]*>)nasa/, '$1<b>x</b> y z');

    // Falls back to the header name, which is valid.
    expect(tagsOf(embedToPreview(page, embed('DYhqaremniv')))['author']).toBe('@nasa');
  });
});

describe('POST /api/extract — instagram', () => {
  it('should fetch only the embed page and return it as a preview document', async () => {
    const { fetch, calls } = fakeFetch({ [embed('DgNWTVJhPJX')]: () => html(REEL_EMBED) });

    const data = await extractOk(
      fetch,
      'https://www.instagram.com/reel/DgNWTVJhPJX/?igsh=MWxhYmNkZWY%3D&utm_source=ig_web',
    );

    expect(calls.map((call) => call.url)).toEqual([embed('DgNWTVJhPJX')]);
    expect(calls[0]?.init?.headers).toMatchObject({
      'User-Agent': expect.stringContaining('StashPreview/'),
    });
    expect(data.kind).toBe('instagram');
    expect(tagsOf(pageOf(data))['og:type']).toBe('video.other');
    expect(pageOf(data)?.url).toBe(embed('DgNWTVJhPJX'));
  });

  it('should never send the sharing parameters nor the account to instagram', async () => {
    const { fetch, calls } = fakeFetch({ [embed('DYhqaremniv')]: () => html(PHOTO_EMBED) });

    await extractOk(fetch, 'https://m.instagram.com/nasa/p/DYhqaremniv/?igsh=secret&utm_source=x');

    expect(calls.map((call) => call.url)).toEqual([embed('DYhqaremniv')]);
  });

  it.each([
    ['429', () => html('', { status: 429 })],
    ['500', () => html('', { status: 500 })],
    ['the login', () => redirect('https://www.instagram.com/accounts/login/?next=%2Fp%2F', 302)],
  ])('should answer without a page on %s', async (_name, answer) => {
    const login = 'https://www.instagram.com/accounts/login/?next=%2Fp%2F';
    const { fetch, calls } = fakeFetch({
      [embed('DYhqaremniv')]: answer,
      [login]: () => html('<title>Login</title>'),
    });

    const data = await extractOk(fetch, 'https://www.instagram.com/p/DYhqaremniv/');

    expect(data).toEqual({ kind: 'instagram', page: null });
    // The post page is not tried afterwards: it answers 429 as well.
    expect(calls.some((call) => call.url === 'https://www.instagram.com/p/DYhqaremniv/')).toBe(
      false,
    );
  });

  it('should answer without a page when the embed has no post in it', async () => {
    const { fetch } = fakeFetch({ [embed('DYhqaremniv')]: () => html('<h1>Oops</h1>') });

    expect(await extractOk(fetch, 'https://www.instagram.com/p/DYhqaremniv/')).toEqual({
      kind: 'instagram',
      page: null,
    });
  });

  it('should answer without a page when the embed is not html', async () => {
    const { fetch } = fakeFetch({
      [embed('DYhqaremniv')]: () =>
        new Response('{}', { headers: { 'Content-Type': 'application/json' } }),
    });

    expect(await extractOk(fetch, 'https://www.instagram.com/p/DYhqaremniv/')).toEqual({
      kind: 'instagram',
      page: null,
    });
  });

  it('should read a page cut at the size limit from its start', async () => {
    const padded = html(`${PHOTO_EMBED}${'<!-- -->'.repeat(400_000)}`);
    const { fetch } = fakeFetch({ [embed('DYhqaremniv')]: () => padded });

    const data = await extractOk(fetch, 'https://www.instagram.com/p/DYhqaremniv/');

    expect(tagsOf(pageOf(data))['author']).toBe('@nasa');
  });

  it('should answer without a page when instagram takes too long', async () => {
    const res = await app({ fetch: hangingFetch, limits: { timeoutMs: 20 } })(
      '/api/extract',
      postJson({ url: 'https://www.instagram.com/p/DYhqaremniv/' }),
    );

    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: ExtractData }).data).toEqual({
      kind: 'instagram',
      page: null,
    });
  });

  it('should still refuse a redirect to a private address', async () => {
    const { fetch } = fakeFetch({ [embed('DYhqaremniv')]: () => redirect('http://10.0.0.1/') });

    expect(await errorCode(fetch, 'https://www.instagram.com/p/DYhqaremniv/')).toEqual({
      status: 400,
      code: 'URL_NOT_ALLOWED',
    });
  });

  it('should keep reading other instagram pages as they are', async () => {
    const profile = 'https://www.instagram.com/nasa/';
    const page = '<meta property="og:title" content="NASA (@nasa)">';
    const { fetch, calls } = fakeFetch({ [profile]: () => html(page) });

    const data = await extractOk(fetch, profile);

    expect(calls.map((call) => call.url)).toEqual([profile]);
    expect(pageOf(data)?.body).toBe(page);
  });

  it('should answer without a page when a profile is blocked', async () => {
    const profile = 'https://www.instagram.com/nasa/';
    const { fetch } = fakeFetch({ [profile]: () => html('', { status: 429 }) });

    expect(await extractOk(fetch, profile)).toEqual({ kind: 'instagram', page: null });
  });

  it('should not read a profile that redirects to the login', async () => {
    const login = 'https://www.instagram.com/accounts/login/';
    const { fetch } = fakeFetch({
      'https://www.instagram.com/nasa/': () => redirect(login, 302),
      [login]: () => html('<title>Login</title>'),
    });

    expect(await extractOk(fetch, 'https://www.instagram.com/nasa/')).toEqual({
      kind: 'instagram',
      page: null,
    });
  });

  it('should refuse a private redirect from a profile', async () => {
    const { fetch } = fakeFetch({
      'https://www.instagram.com/nasa/': () => redirect('http://127.0.0.1/'),
    });

    expect(await errorCode(fetch, 'https://www.instagram.com/nasa/')).toEqual({
      status: 400,
      code: 'URL_NOT_ALLOWED',
    });
  });
});
