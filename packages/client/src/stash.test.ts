import {
  AccountApiError,
  CryptoError,
  createIndexedDbDataKeyStore,
  createMemorySessionStore,
  encryptRecord,
  toBase64Url,
  type SessionStore,
} from '@stash/core';
import { SyncError, createIndexedDbRecordCache } from '@stash/core/sync';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { readHtml } from './read';
import { createStash, type Stash } from './stash';
import { FakeBackend, webPage } from './test/backend';

const EMAIL = 'maria@ejemplo.com';
const PASSWORD = 'calabaza-asada-2026';
const URL_A = 'https://blog.example.com/despensa';
const URL_B = 'https://blog.example.com/otono';
const BODY_WORD = 'garbanzos';

interface Device {
  stash: Stash;
  factory: IDBFactory;
  sessionStore: SessionStore;
  events: EventTarget;
}

const opened: Stash[] = [];

afterEach(async () => {
  for (const stash of opened.splice(0)) {
    await stash.idle();
    stash.dispose();
  }
});

/** One app on one device. Passing the same stores again is the app opening again. */
function device(
  backend: FakeBackend,
  stores: Partial<Pick<Device, 'factory' | 'sessionStore'>> = {},
): Device {
  const factory = stores.factory ?? new IDBFactory();
  const sessionStore = stores.sessionStore ?? createMemorySessionStore();
  const events = new EventTarget();
  const stash = createStash({
    baseUrl: 'https://stash.test',
    fetch: backend.fetch,
    sessionStore,
    dataKeyStore: createIndexedDbDataKeyStore({ indexedDB: factory }),
    cache: createIndexedDbRecordCache({ indexedDB: factory }),
    isOnline: () => backend.online,
    events,
  });
  opened.push(stash);
  return { stash, factory, sessionStore, events };
}

function articleAt(backend: FakeBackend, url: string, title: string) {
  const words = Array.from({ length: 30 }, (_, i) => `palabra${i}`).join(' ');
  backend.pages.set(url, webPage(url, title, [words, `${words} ${BODY_WORD}`, words]));
}

async function registered(backend = new FakeBackend()) {
  const phone = device(backend);
  const { recoveryCode } = await phone.stash.register({ email: EMAIL, password: PASSWORD });
  await phone.stash.idle();
  return { backend, phone, recoveryCode };
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((e: unknown) => e);
  if (error instanceof AccountApiError || error instanceof SyncError) return error.code;
  if (error instanceof CryptoError) return error.code;
  return String(error);
}

/** How many values are stored in the record cache of a device (records and queue). */
async function cachedValues(factory: IDBFactory): Promise<number> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('stash-cache');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  let count = 0;
  for (const name of db.objectStoreNames) {
    if (name === 'meta') continue;
    count += await new Promise<number>((resolve, reject) => {
      const request = db.transaction(name).objectStore(name).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  db.close();
  return count;
}

describe('createStash', () => {
  describe('account', () => {
    it('should register, return the recovery code once and leave the data unlocked', async () => {
      const { phone, recoveryCode } = await registered();

      expect({
        code: /^[A-Z0-9]{28}$/.test(recoveryCode.replace(/[\s-]/g, '')),
        session: (await phone.stash.session())?.email,
      }).toEqual({ code: true, session: EMAIL });
    });

    it('should unlock on opening again without asking for the password', async () => {
      const { backend, phone } = await registered();
      articleAt(backend, URL_A, 'La despensa');
      await phone.stash.save(URL_A);
      await phone.stash.idle();

      const again = device(backend, phone);
      backend.online = false;
      const session = await again.stash.session();
      await again.stash.start();

      expect({
        email: session?.email,
        titles: again.stash.sync.listItems().map((item) => item.title),
      }).toEqual({ email: EMAIL, titles: ['La despensa'] });
    });

    it('should log in on another device and see the same drawer', async () => {
      const { backend, phone } = await registered();
      articleAt(backend, URL_A, 'La despensa');
      await phone.stash.save(URL_A);
      await phone.stash.idle();

      const laptop = device(backend);
      await laptop.stash.login({ email: EMAIL, password: PASSWORD });
      await laptop.stash.idle();

      expect(laptop.stash.sync.listItems().map((item) => item.title)).toEqual(['La despensa']);
    });

    it('should say when the password is wrong', async () => {
      const { backend } = await registered();
      const laptop = device(backend);

      expect(await codeOf(laptop.stash.login({ email: EMAIL, password: 'otra-cosa-larga' }))).toBe(
        'INVALID_CREDENTIALS',
      );
      expect(await laptop.stash.session()).toBeNull();
    });

    it('should log out and forget the data key, the cache and the queue', async () => {
      const { backend, phone } = await registered();
      await phone.stash.save(URL_A);
      backend.online = false;
      await phone.stash.save(URL_B);
      backend.online = true;

      await phone.stash.logout();

      expect({
        session: await phone.stash.session(),
        items: phone.stash.sync.listItems(),
        queue: phone.stash.sync.pendingUploads(),
        cached: await cachedValues(phone.factory),
        reopened: await device(backend, phone).stash.session(),
      }).toEqual({ session: null, items: [], queue: 0, cached: 0, reopened: null });
    });

    it('should recover with the code, hand out a new one and keep the data', async () => {
      const { backend, phone, recoveryCode } = await registered();
      articleAt(backend, URL_A, 'La despensa');
      await phone.stash.save(URL_A);
      await phone.stash.idle();
      const laptop = device(backend);

      const { recoveryCode: fresh } = await laptop.stash.recover({
        email: EMAIL,
        recoveryCode,
        newPassword: 'pimiento-rojo-asado',
      });
      await laptop.stash.idle();
      const reused = await codeOf(
        device(backend).stash.recover({
          email: EMAIL,
          recoveryCode,
          newPassword: 'otra-mas-larga',
        }),
      );

      expect({
        changed: fresh !== recoveryCode,
        titles: laptop.stash.sync.listItems().map((item) => item.title),
        reused,
      }).toEqual({ changed: true, titles: ['La despensa'], reused: 'INVALID_CREDENTIALS' });
    });

    it('should change the password and log in with the new one', async () => {
      const { backend, phone } = await registered();

      await phone.stash.changePassword({
        currentPassword: PASSWORD,
        newPassword: 'pimiento-rojo-asado',
      });
      const laptop = device(backend);
      await laptop.stash.login({ email: EMAIL, password: 'pimiento-rojo-asado' });

      expect({
        phone: (await phone.stash.session())?.email,
        laptop: (await laptop.stash.session())?.email,
        old: await codeOf(device(backend).stash.login({ email: EMAIL, password: PASSWORD })),
      }).toEqual({ phone: EMAIL, laptop: EMAIL, old: 'INVALID_CREDENTIALS' });
    });

    it('should refuse to change the password without the current one', async () => {
      const { phone } = await registered();

      expect(
        await codeOf(
          phone.stash.changePassword({
            currentPassword: 'no-es-esta',
            newPassword: 'nueva-y-larga',
          }),
        ),
      ).toBe('INVALID_CREDENTIALS');
    });

    it('should delete the account only with the password, and forget everything', async () => {
      const { backend, phone } = await registered();
      await phone.stash.save(URL_A);
      let notified = 0;
      phone.stash.subscribe(() => (notified += 1));

      const wrong = await codeOf(phone.stash.deleteAccount({ password: 'no-es-esta' }));
      const stillIn = (await phone.stash.session())?.email;
      await phone.stash.deleteAccount({ password: PASSWORD });

      expect({
        wrong,
        stillIn,
        session: await phone.stash.session(),
        items: phone.stash.sync.listItems(),
        notified: notified > 0,
        users: backend.accounts.users.size,
      }).toEqual({
        wrong: 'INVALID_CREDENTIALS',
        stillIn: EMAIL,
        session: null,
        items: [],
        notified: true,
        users: 0,
      });
    });

    it('should go back to the login, keeping the email and the queue, when the server closes the session', async () => {
      const { backend, phone } = await registered();
      backend.online = false;
      await phone.stash.save(URL_A);
      backend.online = true;
      backend.accounts.sessions.clear();

      await phone.stash.refresh();

      expect({
        session: await phone.stash.session(),
        email: await phone.stash.lastEmail(),
        queue: phone.stash.sync.pendingUploads(),
      }).toEqual({ session: null, email: EMAIL, queue: 1 });
    });

    it('should upload the queue of the same account after logging in again', async () => {
      const { backend, phone } = await registered();
      backend.online = false;
      await phone.stash.save(URL_A);
      backend.online = true;
      backend.accounts.sessions.clear();
      await phone.stash.refresh();

      await phone.stash.login({ email: EMAIL, password: PASSWORD });
      await phone.stash.idle();

      expect({
        queue: phone.stash.sync.pendingUploads(),
        onServer: [...backend.records.rows(EMAIL).values()].filter((row) => row.blob).length,
      }).toEqual({ queue: 0, onServer: 1 });
    });

    it('should not show the data of the previous account to another one', async () => {
      const { backend, phone } = await registered();
      await phone.stash.save(URL_A);
      backend.accounts.sessions.clear();
      await phone.stash.refresh();

      await phone.stash.register({ email: 'otra@ejemplo.com', password: PASSWORD });

      expect(phone.stash.sync.listItems()).toEqual([]);
    });
  });

  describe('saving', () => {
    it('should save at once, then read the page on the device', async () => {
      const { backend, phone } = await registered();
      articleAt(backend, URL_A, 'Cómo ordenar la despensa');

      const saved = await phone.stash.save(URL_A);
      const before = { title: saved.title, queued: saved.queued, preview: saved.preview };
      await phone.stash.idle();
      const item = phone.stash.sync.getItem(saved.id);

      expect({
        before,
        after: {
          title: item?.title,
          kind: item?.content?.kind,
          found: phone.stash.sync.search({ query: BODY_WORD }).map((r) => r.item.id),
        },
      }).toEqual({
        before: { title: URL_A, queued: false, preview: null },
        after: { title: 'Cómo ordenar la despensa', kind: 'article', found: [saved.id] },
      });
    });

    it('should keep the read result it is given and not ask the proxy for the page', async () => {
      const { backend, phone } = await registered();
      const page = webPage(URL_A, 'La despensa', ['uno dos tres '.repeat(30)]);
      const read = readHtml(page.kind === 'web' ? page.page.body : '', URL_A);

      const saved = await phone.stash.save(URL_A, { read });
      await phone.stash.idle();
      const item = phone.stash.sync.getItem(saved.id);

      expect({
        title: item?.title,
        kind: item?.content?.kind,
        extracted: backend.extracted.length,
      }).toEqual({ title: 'La despensa', kind: 'article', extracted: 0 });
    });

    describe('a link already saved', () => {
      /** Saved, read and sorted by hand: what must survive being saved again. */
      async function sorted() {
        const { backend, phone } = await registered();
        articleAt(backend, URL_A, 'La despensa');
        const first = await phone.stash.save(URL_A);
        await phone.stash.idle();
        await phone.stash.change(async (sync) => {
          await sync.classify(first.id, { starred: true });
          await sync.editItem(first.id, { note: 'con ajo' });
          await sync.setRead(first.id, true);
        });
        return { backend, phone, first, reads: backend.extracted.length };
      }

      it('should return the existing item and read it again, keeping how it was sorted', async () => {
        const { backend, phone, first, reads } = await sorted();
        articleAt(backend, URL_A, 'La despensa, ampliada');

        const again = await phone.stash.save(`${URL_A}#otra-parte`);
        await phone.stash.idle();
        const item = phone.stash.sync.getItem(first.id);

        expect({
          returned: [again.id, again.alreadySaved],
          reads: backend.extracted.length - reads,
          listed: phone.stash.sync.listItems().length,
          title: item?.title,
          sorted: [item?.starred, item?.note, item?.read],
        }).toEqual({
          returned: [first.id, true],
          reads: 1,
          listed: 1,
          title: 'La despensa, ampliada',
          sorted: [true, 'con ajo', true],
        });
      });

      it('should keep a title edited by hand when the link is read again', async () => {
        const { backend, phone, first } = await sorted();
        await phone.stash.change((sync) => sync.editItem(first.id, { title: 'Mi despensa' }));
        articleAt(backend, URL_A, 'La despensa, ampliada');

        await phone.stash.save(URL_A);
        await phone.stash.idle();
        const item = phone.stash.sync.getItem(first.id);

        expect([item?.title, item?.preview?.title]).toEqual([
          'Mi despensa',
          'La despensa, ampliada',
        ]);
      });

      it('should leave what it had when the new read fails', async () => {
        const { backend, phone, first } = await sorted();
        backend.pages.delete(URL_A);

        await phone.stash.save(URL_A);
        await phone.stash.idle();

        expect(phone.stash.sync.getItem(first.id)?.title).toBe('La despensa');
      });

      it('should leave what it had when the new read finds nothing', async () => {
        const { backend, phone, first } = await sorted();
        backend.pages.set(URL_A, { kind: 'x', oembed: null, page: null });

        await phone.stash.save(URL_A);
        await phone.stash.idle();

        expect(phone.stash.sync.getItem(first.id)?.title).toBe('La despensa');
      });

      it('should not ask the proxy without connection, and still return the item', async () => {
        const { backend, phone, first, reads } = await sorted();
        backend.online = false;

        const again = await phone.stash.save(URL_A);
        await phone.stash.idle();

        expect([again.id, again.alreadySaved, backend.extracted.length - reads]).toEqual([
          first.id,
          true,
          0,
        ]);
      });

      it('should store the read it is given instead of asking the proxy', async () => {
        const { backend, phone, first, reads } = await sorted();
        const page = webPage(URL_A, 'Desde la pestaña', ['uno dos tres '.repeat(30)]);
        const read = readHtml(page.kind === 'web' ? page.page.body : '', URL_A);

        await phone.stash.save(URL_A, { read });
        await phone.stash.idle();

        expect([
          phone.stash.sync.getItem(first.id)?.title,
          backend.extracted.length - reads,
        ]).toEqual(['Desde la pestaña', 0]);
      });

      it('should not read a link that is only waiting in the queue', async () => {
        const { backend, phone } = await registered();
        articleAt(backend, URL_B, 'El otoño');
        backend.online = false;
        await phone.stash.save(URL_B);

        const again = await phone.stash.save(URL_B);

        expect([again.queued, again.alreadySaved, backend.extracted.length]).toEqual([
          true,
          true,
          0,
        ]);
      });

      it('should recognize a TikTok short link by the video address it led to', async () => {
        const { backend, phone } = await registered();
        const short = 'https://vm.tiktok.com/ZMabc/';
        const video = 'https://www.tiktok.com/@ana/video/7378294254344342827';
        const doc = (url: string, body: string) => ({
          url,
          contentType: 'text/html',
          body,
          truncated: false,
        });
        backend.pages.set(short, {
          kind: 'tiktok',
          oembed: doc(video, JSON.stringify({ title: 'Despensa', author_name: 'Ana' })),
          page: doc(video, '<html></html>'),
        });
        const first = await phone.stash.save(short);
        await phone.stash.idle();

        const again = await phone.stash.save(`${video}?_r=1&_t=ZN-x&is_from_webapp=1`);

        expect([again.id, again.alreadySaved, phone.stash.sync.listItems().length]).toEqual([
          first.id,
          true,
          1,
        ]);
      });
    });

    it('should queue a save without connection and read it once back online', async () => {
      const { backend, phone } = await registered();
      articleAt(backend, URL_A, 'La despensa');
      backend.online = false;

      const saved = await phone.stash.save(URL_A);
      const extractedOffline = backend.extracted.length;
      backend.online = true;
      phone.events.dispatchEvent(new Event('online'));
      await phone.stash.idle();

      expect({
        queued: saved.queued,
        extractedOffline,
        item: phone.stash.sync.getItem(saved.id)?.title,
        queue: phone.stash.sync.pendingUploads(),
      }).toEqual({ queued: true, extractedOffline: 0, item: 'La despensa', queue: 0 });
    });

    it('should keep the bare link, without asking again, when the page cannot be fetched', async () => {
      const { backend, phone } = await registered();

      const saved = await phone.stash.save(URL_A);
      await phone.stash.idle();
      await phone.stash.refresh();

      expect({
        title: phone.stash.sync.getItem(saved.id)?.title,
        content: phone.stash.sync.getItem(saved.id)?.content,
        asked: backend.extracted.length,
      }).toEqual({ title: URL_A, content: { kind: 'none', text: '' }, asked: 1 });
    });

    describe('reading a link again on request', () => {
      /** A link whose first read found nothing, with a title and a note the person wrote. */
      async function unreadable() {
        const { backend, phone } = await registered();
        const saved = await phone.stash.save(URL_A);
        await phone.stash.idle();
        await phone.stash.change(async (sync) => {
          await sync.editItem(saved.id, { title: 'Mi enlace', note: 'para el finde' });
          await sync.classify(saved.id, { starred: true });
        });
        return { backend, phone, saved };
      }

      it('should store what the page gives now and keep the title and the note', async () => {
        const { backend, phone, saved } = await unreadable();
        articleAt(backend, URL_A, 'La despensa');

        const found = await phone.stash.retryRead(saved.id);
        const item = phone.stash.sync.getItem(saved.id);

        expect({
          found,
          preview: item?.preview?.title,
          title: item?.title,
          note: item?.note,
          starred: item?.starred,
        }).toEqual({
          found: true,
          preview: 'La despensa',
          title: 'Mi enlace',
          note: 'para el finde',
          starred: true,
        });
      });

      it('should say false and leave the item when the page still gives nothing', async () => {
        const { backend, phone, saved } = await unreadable();
        const before = phone.stash.sync.getItem(saved.id);
        backend.pages.set(URL_A, { kind: 'x', oembed: null, page: null });

        const empty = await phone.stash.retryRead(saved.id);
        backend.pages.delete(URL_A);
        const gone = await phone.stash.retryRead(saved.id);

        expect({ empty, gone, same: phone.stash.sync.getItem(saved.id) }).toEqual({
          empty: false,
          gone: false,
          same: before,
        });
      });

      it('should throw, and ask again later, when the proxy is busy', async () => {
        const { backend, phone, saved } = await unreadable();
        backend.pages.set(URL_A, { status: 429, code: 'RATE_LIMITED' });

        const busy = await phone.stash.retryRead(saved.id).catch((error: unknown) => error);
        articleAt(backend, URL_A, 'La despensa');

        expect({
          busy: busy instanceof Error,
          again: await phone.stash.retryRead(saved.id),
        }).toEqual({ busy: true, again: true });
      });

      it('should throw without connection, for an unknown item and for one still queued', async () => {
        const { backend, phone, saved } = await unreadable();
        const asked = backend.extracted.length;
        backend.online = false;
        const offline = await codeOf(phone.stash.retryRead(saved.id));
        const queued = await phone.stash.save(URL_B);
        backend.online = true;
        const waiting = await codeOf(phone.stash.retryRead(queued.id));
        const unknown = await codeOf(phone.stash.retryRead('00000000-0000-4000-8000-000000000000'));
        await phone.stash.refresh();

        expect({ offline, waiting, unknown, asked: backend.extracted.length - asked }).toEqual({
          offline: 'OFFLINE',
          waiting: 'INVALID_INPUT',
          unknown: 'NOT_FOUND',
          asked: 1,
        });
      });
    });

    it('should try again later when the proxy is only busy', async () => {
      const { backend, phone } = await registered();
      backend.pages.set(URL_A, { status: 429, code: 'RATE_LIMITED' });
      const saved = await phone.stash.save(URL_A);
      await phone.stash.idle();
      const unread = phone.stash.sync.getItem(saved.id)?.preview;

      articleAt(backend, URL_A, 'La despensa');
      await phone.stash.refresh();

      expect({ unread, title: phone.stash.sync.getItem(saved.id)?.title }).toEqual({
        unread: null,
        title: 'La despensa',
      });
    });

    it('should not lose a classification made while the page was being read', async () => {
      const { backend, phone } = await registered();
      articleAt(backend, URL_A, 'La despensa');

      const saved = await phone.stash.save(URL_A);
      await phone.stash.change((sync) => sync.classify(saved.id, { starred: true }));
      await phone.stash.idle();
      const laptop = device(backend);
      await laptop.stash.login({ email: EMAIL, password: PASSWORD });
      await laptop.stash.idle();
      const synced = laptop.stash.sync.getItem(saved.id);

      expect({ title: synced?.title, starred: synced?.starred }).toEqual({
        title: 'La despensa',
        starred: true,
      });
    });

    it('should not read pages where there is no DOM', async () => {
      const backend = new FakeBackend();
      const factory = new IDBFactory();
      const stash = createStash({
        baseUrl: 'https://stash.test',
        fetch: backend.fetch,
        dataKeyStore: createIndexedDbDataKeyStore({ indexedDB: factory }),
        cache: createIndexedDbRecordCache({ indexedDB: factory }),
        isOnline: () => true,
        readPages: false,
        events: null,
      });
      opened.push(stash);
      await stash.register({ email: EMAIL, password: PASSWORD });

      const saved = await stash.save(URL_A);
      await stash.idle();

      expect({
        asked: backend.extracted.length,
        preview: stash.sync.getItem(saved.id)?.preview,
      }).toEqual({ asked: 0, preview: null });
    });
  });

  describe('changes', () => {
    it('should end the session when a change meets a closed session', async () => {
      const { backend, phone } = await registered();
      const saved = await phone.stash.save(URL_A);
      backend.accounts.sessions.clear();

      const code = await codeOf(
        phone.stash.change((sync) => sync.classify(saved.id, { starred: true })),
      );

      expect({ code, session: await phone.stash.session() }).toEqual({
        code: 'UNAUTHORIZED',
        session: null,
      });
    });

    it('should keep going after a change fails', async () => {
      const { backend, phone } = await registered();
      const saved = await phone.stash.save(URL_A);
      backend.online = false;
      const offline = await codeOf(phone.stash.change((sync) => sync.setRead(saved.id, true)));
      backend.online = true;

      await phone.stash.change((sync) => sync.setRead(saved.id, true));

      expect({ offline, read: phone.stash.sync.getItem(saved.id)?.read }).toEqual({
        offline: 'OFFLINE',
        read: true,
      });
    });
  });

  describe('records of the previous version', () => {
    /** Uploads a version 1 item and a version 1 tag, as the previous version wrote them. */
    async function uploadLegacy(backend: FakeBackend, factory: IDBFactory) {
      const key = await createIndexedDbDataKeyStore({ indexedDB: factory }).load();
      if (key === null) throw new Error('no data key');
      const plaintext = (json: object) => {
        const body = new TextEncoder().encode(JSON.stringify(json));
        const bytes = new Uint8Array(5 + body.length);
        bytes[0] = 1;
        new DataView(bytes.buffer).setUint32(1, body.length);
        bytes.set(body, 5);
        return bytes;
      };
      const item = {
        v: 1,
        kind: 'item',
        url: URL_A,
        source: 'web',
        preview: null,
        content: null,
        categoryId: null,
        tagIds: ['aaaaaaaa-0000-4000-8000-000000000001'],
        priority: 'high',
        status: 'read',
        savedAt: 1,
        updatedAt: 1,
        statusChangedAt: 9,
        thumbnailType: null,
      };
      const tag = { v: 1, kind: 'tag', name: 'cocina', createdAt: 1 };
      const rows = [
        ['aaaaaaaa-0000-4000-8000-000000000002', 'item', item],
        ['aaaaaaaa-0000-4000-8000-000000000001', 'tag', tag],
      ] as const;
      const operations = [];
      for (const [id, kind, json] of rows) {
        const blob = await encryptRecord(key, id, plaintext(json));
        operations.push({ op: 'create', id, kind, blob: toBase64Url(blob) });
      }
      await backend.fetch('https://stash.test/api/records', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await sessionToken(backend)}` },
        body: JSON.stringify({ operations }),
      });
    }

    async function sessionToken(backend: FakeBackend): Promise<string> {
      const [token] = [...backend.accounts.sessions.keys()];
      return token ?? '';
    }

    it('should migrate them when it refreshes, and not write again afterwards', async () => {
      const { backend, phone } = await registered();
      await uploadLegacy(backend, phone.factory);

      await phone.stash.refresh();
      const pushes = backend.records.pushes.length;
      await phone.stash.refresh();
      const item = phone.stash.sync.listItems()[0];

      expect({
        item: [item?.read, item?.starred, item?.note],
        tagGone: [...backend.records.rows(EMAIL).values()].filter(
          ({ kind, blob }) => kind === 'tag' && blob !== null,
        ).length,
        rewrites: backend.records.pushes.length - pushes,
      }).toEqual({ item: [true, true, 'Etiquetas: cocina'], tagGone: 0, rewrites: 0 });
    });
  });

  describe('connection', () => {
    it('should tell listeners when the connection changes, until unsubscribed', async () => {
      const { phone } = await registered();
      let calls = 0;
      const unsubscribe = phone.stash.subscribe(() => (calls += 1));

      phone.events.dispatchEvent(new Event('offline'));
      unsubscribe();
      phone.events.dispatchEvent(new Event('offline'));

      expect(calls).toBe(1);
    });

    it('should start once per session, however often the screens ask', async () => {
      const { backend, phone } = await registered();
      const pulls = backend.records.pulls;

      await Promise.all([phone.stash.start(), phone.stash.start()]);
      await phone.stash.idle();

      expect(backend.records.pulls).toBe(pulls);
    });

    it('should do nothing on refresh while locked', async () => {
      const backend = new FakeBackend();
      const { stash } = device(backend);

      await stash.refresh();

      expect(backend.records.pulls).toBe(0);
    });
  });
});
