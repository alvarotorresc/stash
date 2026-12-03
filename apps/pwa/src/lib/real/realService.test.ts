import type { Stash } from '@stash/client';
import { createIndexedDbDataKeyStore, encryptRecord, toBase64Url } from '@stash/core';
import { FakeBackend, webPage } from '@stash/client/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { realDevice } from '../../test-utils';
import { AccountError, ChangeError, type StashService } from '../service';
import { passwordStrength } from './realService';

const EMAIL = 'maria@ejemplo.com';
const PASSWORD = 'calabaza-asada-2026';
const URL_A = 'https://blog.example.com/despensa';
const URL_B = 'https://www.reddit.com/r/askspain/comments/abc/x/';

const devices: ReturnType<typeof realDevice>[] = [];

afterEach(async () => {
  for (const device of devices.splice(0)) {
    await device.stash.idle();
    device.stash.dispose();
  }
});

function device(backend = new FakeBackend()) {
  const created = realDevice(backend);
  devices.push(created);
  return created;
}

async function signedUp(backend = new FakeBackend()) {
  const phone = device(backend);
  const { recoveryCode } = await phone.service.register(EMAIL, PASSWORD);
  await phone.service.getSession();
  await phone.stash.idle();
  return { ...phone, recoveryCode };
}

async function failure(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((e: unknown) => e);
  if (error instanceof AccountError || error instanceof ChangeError) {
    return `${error.name}:${error.code}`;
  }
  return String(error);
}

async function itemByUrl(service: StashService, url: string) {
  const item = (await service.listItems()).find((entry) => entry.url === url);
  if (!item) throw new Error(`No item for ${url}`);
  return item;
}

describe('createRealService', () => {
  describe('account', () => {
    it('should register and hand the recovery code without separators', async () => {
      const { service, recoveryCode } = await signedUp();
      const session = await service.getSession();

      expect({
        code: recoveryCode,
        email: session?.email,
        last: service.lastEmail(),
        remembered: (session?.rememberedUntil.getTime() ?? 0) > Date.now(),
      }).toEqual({
        code: expect.stringMatching(/^[0-9A-Z]{28}$/),
        email: EMAIL,
        last: EMAIL,
        remembered: true,
      });
    });

    it('should name account failures as the screens expect', async () => {
      const { backend, service, recoveryCode } = await signedUp();
      const laptop = device(backend).service;

      const results = {
        taken: await failure(laptop.register(EMAIL, PASSWORD)),
        wrongLogin: await failure(laptop.login(EMAIL, 'otra-cosa-larga')),
        badCode: await failure(laptop.recover(EMAIL, 'not-a-code', 'nueva-contraseña')),
        wrongCode: await failure(
          laptop.recover(
            EMAIL,
            recoveryCode.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')),
            'x'.repeat(12),
          ),
        ),
        short: await failure(laptop.register('nuevo@ejemplo.com', 'corta')),
        wrongPassword: await failure(service.changePassword('no-es-esta', 'nueva-y-larga')),
        wrongDelete: await failure(service.deleteAccount('no-es-esta')),
      };
      backend.online = false;
      const offline = await failure(laptop.login(EMAIL, PASSWORD));
      backend.online = true;
      backend.accounts.failures.set('/api/auth/prelogin', { status: 429, code: 'RATE_LIMITED' });
      const limited = await failure(laptop.login(EMAIL, PASSWORD));

      expect({ ...results, offline, limited }).toEqual({
        taken: 'AccountError:email-taken',
        wrongLogin: 'AccountError:invalid-credentials',
        badCode: 'AccountError:invalid-code',
        wrongCode: 'AccountError:invalid-code',
        short: 'AccountError:weak-password',
        wrongPassword: 'AccountError:wrong-password',
        wrongDelete: 'AccountError:wrong-password',
        offline: 'AccountError:offline',
        limited: 'AccountError:rate-limited',
      });
    });

    it('should pass on failures the screens have no name for', async () => {
      const backend = new FakeBackend();
      const { service } = device(backend);
      backend.accounts.failures.set('/api/auth/register', { status: 500, code: 'INTERNAL_ERROR' });

      expect(await failure(service.register(EMAIL, PASSWORD))).toMatch(/INTERNAL_ERROR|Error/);
    });

    it('should recover, show a new code and keep the data', async () => {
      const { backend, service, stash, recoveryCode } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Texto del artículo.']));
      await service.save(URL_A);
      await stash.idle();
      const laptop = device(backend);

      const { recoveryCode: fresh } = await laptop.service.recover(
        EMAIL,
        recoveryCode,
        'pimiento-rojo-asado',
      );
      await laptop.service.getSession();
      await laptop.stash.idle();

      expect({
        fresh: fresh !== recoveryCode && /^[0-9A-Z]{28}$/.test(fresh),
        titles: (await laptop.service.listItems()).map((item) => item.title),
      }).toEqual({ fresh: true, titles: ['La despensa'] });
    });

    it('should change the password', async () => {
      const { backend, service } = await signedUp();

      await service.changePassword(PASSWORD, 'pimiento-rojo-asado');
      const laptop = device(backend).service;
      await laptop.login(EMAIL, 'pimiento-rojo-asado');

      expect((await laptop.getSession())?.email).toBe(EMAIL);
    });

    it('should log out, clearing the local copy and the queue', async () => {
      const { backend, service, stash } = await signedUp();
      await service.save(URL_A);
      backend.online = false;
      await service.save(URL_B);
      backend.online = true;

      await service.logout();

      expect({
        session: await service.getSession(),
        items: stash.sync.listItems().length,
        queue: stash.sync.pendingUploads(),
      }).toEqual({ session: null, items: 0, queue: 0 });
    });

    it('should delete the account with the password', async () => {
      const { backend, service } = await signedUp();

      await service.deleteAccount(PASSWORD);

      expect({ session: await service.getSession(), users: backend.accounts.users.size }).toEqual({
        session: null,
        users: 0,
      });
    });

    it('should measure passwords with the core rules', () => {
      expect([
        passwordStrength(''),
        passwordStrength('password123')?.blocked,
        passwordStrength('corta')?.level,
        passwordStrength('diez-letras')?.level,
        passwordStrength('catorce-letras')?.level,
        passwordStrength('una frase bien larga')?.level,
      ]).toEqual([null, true, 1, 2, 3, 4]);
    });
  });

  describe('items', () => {
    it('should tell when a saved link was already in the drawer, without a second item', async () => {
      const { backend, service, stash } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos y lentejas.']));
      const first = await service.save(URL_A);
      await stash.idle();

      const again = await service.save(`${URL_A}?utm_source=chat`);

      expect({
        firstMark: first.alreadySaved,
        id: again.id,
        alreadySaved: again.alreadySaved,
        listed: (await service.listItems()).length,
      }).toEqual({ firstMark: false, id: first.id, alreadySaved: true, listed: 1 });
    });

    it('should save at once and show the page once read', async () => {
      const { backend, service, stash } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos y lentejas.']));

      const saved = await service.save(URL_A);
      await stash.idle();
      const detail = await service.getItem(saved.id);

      expect({
        saved: { title: saved.title, queued: saved.queued, origin: saved.origin },
        detail: { title: detail?.title, kind: detail?.content.kind },
        found: (
          await service.search({
            query: 'lentejas',
            read: 'all',
            starred: 'all',
            source: 'all',
            category: 'all',
          })
        ).map((result) => ({ id: result.item.id, snippet: !!result.snippet })),
      }).toEqual({
        saved: { title: URL_A, queued: false, origin: 'blog.example.com' },
        detail: { title: 'La despensa', kind: 'article' },
        found: [{ id: saved.id, snippet: true }],
      });
    });

    it('should queue a save offline and upload it when the connection is back', async () => {
      const { backend, service, stash, events } = await signedUp();
      backend.online = false;

      const saved = await service.save(URL_B);
      backend.online = true;
      events.dispatchEvent(new Event('online'));
      await stash.idle();

      expect({ queued: saved.queued, now: (await itemByUrl(service, URL_B)).queued }).toEqual({
        queued: true,
        now: false,
      });
    });

    it('should not find an item that is gone', async () => {
      const { service } = await signedUp();

      expect(await service.getItem('missing')).toBeNull();
    });

    it('should classify, star and undo a read mark to the one before', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);
      const category = await service.createCategory('Casa');

      await service.classify(saved.id, { categoryId: category.id, starred: true });
      await service.setRead(saved.id, true);
      const undo = await service.setRead(saved.id, false);
      await undo();
      const item = await itemByUrl(service, URL_A);

      expect({
        category: item.categoryId,
        starred: item.starred,
        read: item.read,
        counts: (await service.listCategories()).map((entry) => entry.count),
      }).toEqual({ category: category.id, starred: true, read: true, counts: [1] });
    });

    it('should delete an item and bring it back with undo', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);

      const undo = await service.deleteItem(saved.id);
      const gone = (await service.listItems()).length;
      await undo();

      expect({ gone, back: (await service.listItems()).map((item) => item.id) }).toEqual({
        gone: 0,
        back: [saved.id],
      });
    });

    it('should refuse changes offline with a clear error', async () => {
      const { backend, service } = await signedUp();
      const saved = await service.save(URL_A);
      backend.online = false;

      expect(await failure(service.classify(saved.id, { starred: true }))).toBe(
        'ChangeError:offline',
      );
      expect(await failure(service.setRead(saved.id, true))).toBe('ChangeError:offline');
      expect(await failure(service.deleteItem(saved.id))).toBe('ChangeError:offline');
    });

    it('should report a busy server and other failures apart', async () => {
      const { backend, service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await stash.idle();

      backend.records.nextError = { status: 429, code: 'RATE_LIMITED' };
      const busy = await failure(service.classify(saved.id, { starred: true }));
      backend.records.nextError = { status: 413, code: 'QUOTA_EXCEEDED' };
      const quota = await failure(service.save(URL_B));

      expect({ busy, quota }).toEqual({
        busy: 'ChangeError:rate-limited',
        quota: 'ChangeError:failed',
      });
    });

    it('should find items without category with the "none" filter', async () => {
      const { service } = await signedUp();
      const first = await service.save(URL_A);
      await service.save(URL_B);
      const category = await service.createCategory('Casa');
      await service.classify(first.id, { categoryId: category.id });

      const results = await service.search({
        query: '',
        read: 'all',
        starred: 'all',
        source: 'all',
        category: 'none',
      });

      expect(results.map((result) => result.item.url)).toEqual([URL_B]);
    });

    it('should show decrypted thumbnails as blob URLs, made once per image', async () => {
      const { service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await stash.idle();
      await stash.change((sync) =>
        sync.setReadResult(saved.id, {
          preview: null,
          content: null,
          thumbnail: { type: 'image/webp', bytes: new Uint8Array([1, 2, 3]) },
        }),
      );

      const first = (await itemByUrl(service, URL_A)).thumbnail.src;
      const again = (await itemByUrl(service, URL_A)).thumbnail.src;
      await service.logout();

      expect({ blob: first?.startsWith('blob:'), same: first === again }).toEqual({
        blob: true,
        same: true,
      });
    });
  });

  describe('thumbnail object URLs', () => {
    async function withThumbnail(url: string, service: StashService, stash: Stash) {
      const saved = await service.save(url);
      await stash.idle();
      await stash.change((sync) =>
        sync.setReadResult(saved.id, {
          preview: null,
          content: null,
          thumbnail: { type: 'image/webp', bytes: new Uint8Array([1, 2, 3]) },
        }),
      );
      return saved.id;
    }

    function spyOnUrls() {
      let count = 0;
      const revoked: string[] = [];
      vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${++count}`);
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
      return revoked;
    }

    afterEach(() => vi.restoreAllMocks());

    it('should revoke them when the session ends', async () => {
      const { service, stash } = await signedUp();
      await withThumbnail(URL_A, service, stash);
      const revoked = spyOnUrls();
      await service.listItems();

      await service.logout();

      expect(revoked).toEqual(['blob:test/1']);
    });

    it('should revoke the one of an item that was deleted', async () => {
      const { service, stash } = await signedUp();
      const id = await withThumbnail(URL_A, service, stash);
      const revoked = spyOnUrls();
      await service.listItems();

      await stash.change((sync) => sync.deleteItem(id));
      await service.listItems();

      expect(revoked).toEqual(['blob:test/1']);
    });

    it('should not touch the image of an item that stays', async () => {
      const { service, stash } = await signedUp();
      await withThumbnail(URL_A, service, stash);
      const revoked = spyOnUrls();

      await service.listItems();
      await service.listItems();

      expect(revoked).toEqual([]);
    });
  });

  describe('categories and tags', () => {
    it('should create, reuse, rename, reorder and delete categories', async () => {
      const { service } = await signedUp();
      const casa = await service.createCategory('Casa');
      const again = await service.createCategory(' casa ');
      const trabajo = await service.createCategory('Trabajo');

      await service.renameCategory(casa.id, 'Hogar');
      await service.reorderCategories([trabajo.id, casa.id]);
      const ordered = (await service.listCategories()).map((entry) => entry.name);
      await service.deleteCategory(trabajo.id);

      expect({
        reused: again.id === casa.id,
        ordered,
        left: (await service.listCategories()).map((entry) => entry.name),
      }).toEqual({ reused: true, ordered: ['Trabajo', 'Hogar'], left: ['Hogar'] });
    });
  });

  describe('export and connection', () => {
    it('should export everything readable as JSON', async () => {
      const { backend, service, stash } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos.']));
      const saved = await service.save(URL_A);
      await stash.idle();
      const category = await service.createCategory('Casa');
      await service.classify(saved.id, { categoryId: category.id, starred: true });
      await stash.change((sync) => sync.editItem(saved.id, { note: 'con ajo' }));

      const data = JSON.parse(await (await service.exportAll()).text()) as {
        items: {
          title: string;
          category: string;
          starred: boolean;
          read: boolean;
          note: string;
          text: string;
        }[];
        categories: string[];
      };

      expect({
        item: data.items.map(({ title, category: name, starred, read, note }) => ({
          title,
          name,
          starred,
          read,
          note,
        })),
        text: data.items[0]?.text.includes('Garbanzos'),
        categories: data.categories,
      }).toEqual({
        item: [{ title: 'La despensa', name: 'Casa', starred: true, read: false, note: 'con ajo' }],
        text: true,
        categories: ['Casa'],
      });
    });

    it('should still export an item discarded in an earlier version, with its tag names', async () => {
      const { backend, service, stash, factory } = await signedUp();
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
      const tagId = 'aaaaaaaa-0000-4000-8000-000000000001';
      const itemId = 'aaaaaaaa-0000-4000-8000-000000000002';
      const rows = [
        [tagId, 'tag', { v: 1, kind: 'tag', name: 'cocina', createdAt: 1 }],
        [
          itemId,
          'item',
          {
            v: 1,
            kind: 'item',
            url: URL_A,
            source: 'web',
            preview: null,
            content: null,
            categoryId: null,
            tagIds: [tagId],
            priority: null,
            status: 'discarded',
            savedAt: 1,
            updatedAt: 1,
            statusChangedAt: 2,
            thumbnailType: null,
          },
        ],
      ] as const;
      const operations = [];
      for (const [id, kind, json] of rows) {
        const blob = await encryptRecord(key, id, plaintext(json));
        operations.push({ op: 'create', id, kind, blob: toBase64Url(blob) });
      }
      const [token] = [...backend.accounts.sessions.keys()];
      await backend.fetch('https://stash.test/api/records', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ operations }),
      });
      await stash.refresh();

      const data = JSON.parse(await (await service.exportAll()).text()) as {
        items: unknown[];
        discarded: { url: string; tags: string[] }[];
      };

      expect({
        items: data.items.length,
        discarded: data.discarded.map(({ url, tags }) => ({ url, tags })),
      }).toEqual({ items: 0, discarded: [{ url: URL_A, tags: ['cocina'] }] });
    });

    it('should export the thumbnail as base64, and null when there is none', async () => {
      const { service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await service.save(URL_B);
      await stash.idle();
      await stash.change((sync) =>
        sync.setReadResult(saved.id, {
          preview: null,
          content: null,
          thumbnail: { type: 'image/webp', bytes: new Uint8Array([1, 2, 3, 250]) },
        }),
      );

      const data = JSON.parse(await (await service.exportAll()).text()) as {
        items: { url: string; thumbnail: { type: string; base64: string } | null }[];
      };

      expect(Object.fromEntries(data.items.map((item) => [item.url, item.thumbnail]))).toEqual({
        [URL_A]: { type: 'image/webp', base64: btoa(String.fromCharCode(1, 2, 3, 250)) },
        [URL_B]: null,
      });
    });

    it('should tell subscribers when the connection changes', async () => {
      const { backend, service, events } = await signedUp();
      let calls = 0;
      const unsubscribe = service.subscribe(() => (calls += 1));

      backend.online = false;
      events.dispatchEvent(new Event('offline'));
      unsubscribe();

      expect({ calls, online: service.isOnline() }).toEqual({ calls: 1, online: false });
    });
  });
});
