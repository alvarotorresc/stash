import type { ThumbnailMaker } from '@stash/client';
import { webPage } from '@stash/client/testing';
import { API_PATHS } from '@stash/core/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPopupService } from './popupService';
import { AccountError, type PopupService } from './service';
import { createBadgedPendingLinks } from './services';
import type { TabApi } from './tab';
import { EMAIL, memoryArea, otherDevice, PASSWORD, profile } from './test-utils';

const URL_A = 'https://blog.example.com/despensa';
const URL_B = 'https://blog.example.com/otono';
const WORDS = Array.from({ length: 40 }, (_, i) => `palabra${i}`).join(' ');

const opened: { idle(): Promise<void>; dispose(): void }[] = [];

afterEach(async () => {
  for (const stash of opened.splice(0)) {
    await stash.idle();
    stash.dispose();
  }
});

function articleHtml(title: string, extra = '') {
  return `<html><head><title>${title}</title><meta property="og:description" content="Resumen"></head><body><article><h1>${title}</h1><p>${WORDS}</p><p>${WORDS} garbanzos</p>${extra}<p>${WORDS}</p></article></body></html>`;
}

const noTab: TabApi = {
  tabs: { query: () => Promise.resolve([]) },
  scripting: { executeScript: () => Promise.reject(new Error('blocked')) },
};

/** The popup of an extension whose account exists on another device. */
async function popup(
  options: { access?: boolean; tabApi?: TabApi; makeThumbnail?: ThumbnailMaker | null } = {},
) {
  const device = profile();
  const phone = otherDevice(device.backend);
  opened.push(phone);
  await phone.register({ email: EMAIL, password: PASSWORD });
  const stash = device.stash(true, options.makeThumbnail);
  opened.push(stash);
  const requestHostAccess = vi.fn(() => Promise.resolve(options.access ?? true));
  const pending = createBadgedPendingLinks(device.area, () => {});
  const service = createPopupService({
    stash,
    tabApi: options.tabApi ?? noTab,
    pending,
    requestHostAccess,
  });
  return {
    ...device,
    phone,
    stash,
    service,
    pending,
    requestHostAccess,
    contextStash: device.stash,
  };
}

async function signedIn(options?: Parameters<typeof popup>[0]) {
  const context = await popup(options);
  await context.service.login(EMAIL, PASSWORD);
  return context;
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (failure: unknown) => (failure instanceof AccountError ? failure.code : String(failure)),
  );

describe('accounts', () => {
  it('should log in, remember the email and open the session', async () => {
    const { service, area } = await popup();
    expect(await service.getSession()).toBeNull();

    await service.login(EMAIL, PASSWORD);

    expect({
      session: await service.getSession(),
      email: service.lastEmail(),
      stored: area.data.has('stash-session'),
    }).toEqual({ session: { email: EMAIL }, email: EMAIL, stored: true });
  });

  it('should ask for the host permission before anything else, and stop without it', async () => {
    const { service, backend, requestHostAccess } = await popup({ access: false });
    const calls = backend.accounts.calls.length;

    expect(await codeOf(service.login(EMAIL, PASSWORD))).toBe('no-access');
    expect({
      asked: requestHostAccess.mock.calls.length,
      calls: backend.accounts.calls.length - calls,
    }).toEqual({
      asked: 1,
      calls: 0,
    });
  });

  it('should go on when the browser fails to answer the permission request', async () => {
    const { service, stash } = await popup();
    const failing = createPopupService({
      stash,
      tabApi: noTab,
      pending: createBadgedPendingLinks(memoryArea(), () => {}),
      requestHostAccess: () => Promise.reject(new Error('not allowed')),
    });

    await failing.login(EMAIL, PASSWORD);

    expect(await service.getSession()).toEqual({ email: EMAIL });
  });

  it.each([
    ['a wrong password', 'invalid-credentials'],
    ['no connection', 'offline'],
  ])('should name %s as %s', async (what, code) => {
    const { service, backend } = await popup();
    if (what === 'no connection') backend.online = false;

    expect(
      await codeOf(
        service.login(EMAIL, what === 'no connection' ? PASSWORD : 'otra-contraseña-larga'),
      ),
    ).toBe(code);
  });

  it('should name a rate limit', async () => {
    const { service, backend } = await popup();
    backend.accounts.failures.set(API_PATHS.prelogin, { status: 429, code: 'RATE_LIMITED' });

    expect(await codeOf(service.login(EMAIL, PASSWORD))).toBe('rate-limited');
  });

  it('should pass unexpected failures on as they are', async () => {
    const { service, backend } = await popup();
    backend.accounts.failures.set(API_PATHS.prelogin, { status: 500, code: 'INTERNAL_ERROR' });

    expect(await codeOf(service.login(EMAIL, PASSWORD))).not.toBe('resolved');
  });

  it('should close the session and forget the data, the queue and the waiting links', async () => {
    const { service, pending, area, stash } = await signedIn();
    await service.save({ url: URL_A, title: 'A', html: articleHtml('A') });
    await pending.add(URL_B);

    await service.logout();

    expect({
      session: await service.getSession(),
      email: service.lastEmail(),
      waiting: await pending.list(),
      stored: area.data.has('stash-session'),
      items: stash.sync.listItems().length,
    }).toEqual({ session: null, email: null, waiting: [], stored: false, items: 0 });
  });
});

describe('saving the open tab', () => {
  it('should store the page read from the tab and not ask the proxy for it', async () => {
    const { service, backend, stash } = await signedIn();

    const saved = await service.save({
      url: URL_A,
      title: 'La despensa',
      html: articleHtml('La despensa'),
    });
    await stash.idle();
    const detail = await service.getItem(saved.id);

    expect({
      title: saved.title,
      domain: saved.domain,
      alreadySaved: saved.alreadySaved,
      extracted: backend.extracted.length,
      summary: detail?.summary.includes('garbanzos'),
    }).toEqual({
      title: 'La despensa',
      domain: 'blog.example.com',
      alreadySaved: false,
      extracted: 0,
      summary: true,
    });
  });

  it('should say a link was already saved and keep one item', async () => {
    const { service, stash } = await signedIn();
    const first = await service.save({ url: URL_A, title: 'A', html: articleHtml('A') });

    const again = await service.save({ url: `${URL_A}#otra-parte`, title: 'A' });
    await stash.idle();

    expect({
      id: again.id,
      alreadySaved: again.alreadySaved,
      listed: (await service.listItems()).length,
    }).toEqual({
      id: first.id,
      alreadySaved: true,
      listed: 1,
    });
  });

  it('should save a page that could not be read and let the proxy read it', async () => {
    const { service, backend, stash } = await signedIn();
    backend.pages.set(URL_B, webPage(URL_B, 'El otoño', [WORDS, `${WORDS} garbanzos`, WORDS]));

    const saved = await service.save({ url: URL_B, title: ' Título de la pestaña ' });
    await stash.idle();
    const [listed] = await service.listItems();

    expect({ shown: saved.title, listed: listed?.title, extracted: backend.extracted }).toEqual({
      shown: 'Título de la pestaña',
      listed: 'El otoño',
      extracted: [URL_B],
    });
  });

  it('should refuse an address that is not a web page', async () => {
    const { service } = await signedIn();

    await expect(service.save({ url: 'javascript:alert(1)', title: 'x' })).rejects.toThrow(
      'Only web pages',
    );
  });

  it('should classify what it saved and offer the categories', async () => {
    const { service, stash } = await signedIn();
    const saved = await service.save({ url: URL_A, title: 'A', html: articleHtml('A') });
    const category = await stash.change((sync) => sync.createCategory('Casa'));

    await service.classify(saved.id, { starred: true, categoryId: category.id });

    expect({
      categories: await service.listCategories(),
      item: [stash.sync.getItem(saved.id)?.starred, stash.sync.getItem(saved.id)?.categoryId],
    }).toEqual({
      categories: [{ id: category.id, name: 'Casa', parentId: null }],
      item: [true, category.id],
    });
  });

  it('should read the open tab through the browser API', async () => {
    const tabApi: TabApi = {
      tabs: { query: () => Promise.resolve([{ id: 1, url: 'https://example.com/', title: 'T' }]) },
      scripting: { executeScript: () => Promise.reject(new Error('blocked')) },
    };
    const { service } = await popup({ tabApi });

    expect(await service.currentTab()).toEqual({ url: 'https://example.com/', title: 'T' });
  });
});

describe('the list and the reading view', () => {
  async function withItems(): Promise<{ service: PopupService; ids: string[] }> {
    const { service, stash } = await signedIn();
    const a = await service.save({
      url: URL_A,
      title: 'A',
      html: articleHtml(
        'La despensa',
        '<script>alert(1)</script><img src="/x.png" onerror="alert(1)">',
      ),
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const b = await service.save({ url: URL_B, title: 'B' });
    await stash.idle();
    return { service, ids: [a.id, b.id] };
  }

  it('should list what is pending, newest first', async () => {
    const { service, ids } = await withItems();

    const items = await service.listItems();

    expect(items.map((item) => item.id)).toEqual([ids[1], ids[0]]);
    expect(items[1]).toMatchObject({
      title: 'La despensa',
      origin: 'blog.example.com',
      source: 'Web, blog.example.com',
      kind: 'article',
      status: 'ready',
      starred: false,
      read: false,
      queued: false,
    });
  });

  it('should mark a link as seen and not seen again, and keep subcategories apart', async () => {
    const { service, stash } = await signedIn();
    const saved = await service.save({ url: URL_A, title: 'A', html: articleHtml('A') });
    const top = await stash.change((sync) => sync.createCategory('Recetas'));
    const sub = await stash.change((sync) => sync.createCategory('Postres', { parentId: top.id }));

    await service.setRead(saved.id, true);
    const seen = stash.sync.getItem(saved.id)?.read;
    await service.setRead(saved.id, false);

    expect({
      seen,
      back: stash.sync.getItem(saved.id)?.read,
      subcategory: (await service.listCategories()).find((c) => c.id === sub.id)?.parentId,
    }).toEqual({ seen: true, back: false, subcategory: top.id });
  });

  it('should name where a Reddit link or an account comes from', async () => {
    const { service } = await signedIn();
    await service.save({ url: 'https://www.reddit.com/r/askspain/comments/1/x/', title: 'R' });
    await service.save({ url: 'https://x.com/ana/status/1', title: 'X' });

    const sources = (await service.listItems()).map((item) => item.source).sort();

    expect(sources).toEqual(['Reddit, r/askspain', 'X, @ana']);
  });

  it('should not list what was marked read or deleted', async () => {
    const { service, stash } = await signedIn();
    const read = await service.save({ url: URL_A, title: 'A', html: articleHtml('A') });
    const gone = await service.save({ url: URL_B, title: 'B', html: articleHtml('B') });
    await stash.change((sync) => sync.setRead(read.id, true));
    await stash.change((sync) => sync.deleteItem(gone.id));

    expect(await service.listItems()).toEqual([]);
  });

  it('should show the text of an article as plain text, without markup', async () => {
    const { service, ids } = await withItems();

    const detail = await service.getItem(ids[0]!);

    expect({
      url: detail?.url,
      clean: !/<script|onerror|<p>/.test(detail?.summary ?? ''),
      text: detail?.summary.includes('garbanzos'),
    }).toEqual({ url: URL_A, clean: true, text: true });
  });

  it('should show nothing for a link the proxy could not read', async () => {
    const { service, ids } = await withItems();

    const detail = await service.getItem(ids[1]!);

    expect(detail?.summary).toBe('');
  });

  it('should show a queued link as waiting for the network', async () => {
    const { service, backend, stash } = await signedIn();
    backend.online = false;
    const saved = await service.save({ url: URL_A, title: 'A' });
    await stash.idle();

    expect(await service.getItem(saved.id)).toMatchObject({ queued: true, summary: '' });
  });

  it('should keep the text as written, with its line breaks and no markup read', async () => {
    const { service, stash } = await signedIn();
    const saved = await service.save({ url: URL_A, title: 'A' });
    await stash.change((sync) =>
      sync.setReadResult(saved.id, {
        preview: null,
        content: { kind: 'article', text: 'Primera <b>línea</b>\n\nSegunda & última' },
      }),
    );

    expect((await service.getItem(saved.id))?.summary).toBe(
      'Primera <b>línea</b>\n\nSegunda & última',
    );
  });

  it('should cut a very long text', async () => {
    const { service, stash } = await signedIn();
    const saved = await service.save({ url: URL_A, title: 'A' });
    await stash.change((sync) =>
      sync.setReadResult(saved.id, {
        preview: null,
        content: { kind: 'article', text: 'a'.repeat(20_000) },
      }),
    );

    const summary = (await service.getItem(saved.id))?.summary ?? '';

    expect([summary.length, summary.endsWith('…')]).toEqual([5000, true]);
  });

  it('should use the description when the link has no text', async () => {
    const { service, stash } = await signedIn();
    const saved = await service.save({ url: URL_A, title: 'A' });
    await stash.change((sync) =>
      sync.setReadResult(saved.id, {
        preview: {
          title: 'T',
          description: 'Una descripción',
          siteName: null,
          author: null,
          imageUrl: null,
          publishedAt: null,
        },
        content: { kind: 'none', text: '' },
      }),
    );

    expect((await service.getItem(saved.id))?.summary).toBe('Una descripción');
  });

  it('should not find an item that does not exist', async () => {
    const { service } = await signedIn();

    expect(await service.getItem('nope')).toBeNull();
  });
});

describe('links picked from the menu while locked', () => {
  it('should save them once unlocked and stop waiting for them', async () => {
    const { service, pending, stash } = await signedIn();
    await pending.add(URL_A);
    await pending.add(URL_B);

    const saved = await service.savePendingLinks();
    await stash.idle();

    expect({
      saved,
      waiting: await pending.list(),
      listed: (await service.listItems()).length,
    }).toEqual({ saved: 2, waiting: [], listed: 2 });
  });

  it('should keep the ones it could not save for the next time', async () => {
    const { pending, stash } = await signedIn();
    const failing = { ...stash, save: vi.fn().mockRejectedValue(new Error('server down')) };
    const service = createPopupService({
      stash: failing as unknown as typeof stash,
      tabApi: noTab,
      pending,
      requestHostAccess: () => Promise.resolve(true),
    });
    await pending.add(URL_A);

    expect(await service.savePendingLinks()).toBe(0);
    expect(await pending.list()).toEqual([URL_A]);
  });
});

describe('thumbnails', () => {
  const IMAGE = 'https://cdn.example.com/cover.jpg';
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1]);
  const make: ThumbnailMaker = async () => ({
    type: 'image/webp',
    bytes: new Uint8Array([1, 2, 3]),
  });
  const withImage = articleHtml('La despensa').replace(
    '</head>',
    `<meta property="og:image" content="${IMAGE}"></head>`,
  );

  it('should show the thumbnail of a saved page in the list and in the reading view', async () => {
    const { service, stash, backend } = await signedIn({ makeThumbnail: make });
    backend.images.set(IMAGE, { type: 'image/jpeg', bytes: JPEG });

    const saved = await service.save({ url: URL_A, title: 'A', html: withImage });
    await stash.idle();
    const [listed] = await service.listItems();
    const detail = await service.getItem(saved.id);

    expect({
      list: listed?.thumbnail.src?.startsWith('blob:'),
      reading: detail?.thumbnail.src?.startsWith('blob:'),
      imageRequests: backend.imagesFetched,
    }).toEqual({ list: true, reading: true, imageRequests: [IMAGE] });
  });

  it('should keep the color tone for an item without thumbnail', async () => {
    const { service, stash } = await signedIn({ makeThumbnail: make });
    await service.save({ url: URL_A, title: 'A', html: articleHtml('La despensa') });
    await stash.idle();

    const [listed] = await service.listItems();

    expect(listed?.thumbnail).toEqual({ tone: 1 });
  });

  it('should leave thumbnails to a context with a DOM: the background saves without one', async () => {
    const { service, backend, stash, contextStash } = await signedIn({ makeThumbnail: make });
    backend.images.set(IMAGE, { type: 'image/jpeg', bytes: JPEG });
    backend.pages.set(URL_B, webPage(URL_B, 'Otoño', ['uno dos tres'], IMAGE));
    const background = contextStash(false);
    opened.push(background);
    await background.start();
    const saved = await background.save(URL_B);
    await background.idle();
    const beforeSync = {
      requests: backend.imagesFetched.length,
      thumbnail: background.sync.getItem(saved.id)?.thumbnail ?? null,
    };

    await stash.refresh();
    await stash.idle();
    const [listed] = await service.listItems();

    expect({
      beforeSync,
      afterSync: listed?.thumbnail.src?.startsWith('blob:'),
    }).toEqual({ beforeSync: { requests: 0, thumbnail: null }, afterSync: true });
  });

  it('should revoke the object URLs on logout', async () => {
    const created: string[] = [];
    const revoked: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      created.push(`blob:ext/${created.length + 1}`);
      return created.at(-1) ?? '';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
    const { service, stash, backend } = await signedIn({ makeThumbnail: make });
    backend.images.set(IMAGE, { type: 'image/jpeg', bytes: JPEG });
    await service.save({ url: URL_A, title: 'A', html: withImage });
    await stash.idle();
    await service.listItems();

    await service.logout();

    expect({ created, revoked }).toEqual({ created: ['blob:ext/1'], revoked: ['blob:ext/1'] });
    vi.restoreAllMocks();
  });
});
