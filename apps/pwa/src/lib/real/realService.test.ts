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

      backend.accounts.failures.set('/api/auth/register', {
        status: 403,
        code: 'REGISTRATION_CLOSED',
      });
      const closed = await failure(laptop.register('nuevo@ejemplo.com', PASSWORD));

      expect({ ...results, offline, limited, closed }).toEqual({
        taken: 'AccountError:email-taken',
        wrongLogin: 'AccountError:invalid-credentials',
        badCode: 'AccountError:invalid-code',
        wrongCode: 'AccountError:invalid-code',
        short: 'AccountError:weak-password',
        wrongPassword: 'AccountError:wrong-password',
        wrongDelete: 'AccountError:wrong-password',
        offline: 'AccountError:offline',
        limited: 'AccountError:rate-limited',
        closed: 'AccountError:registration-closed',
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
        detail: { title: detail?.title, label: detail?.typeLabel, summary: detail?.summary },
      }).toEqual({
        saved: { title: URL_A, queued: false, origin: 'blog.example.com' },
        detail: { title: 'La despensa', label: 'Artículo', summary: 'Garbanzos y lentejas.' },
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

    it('should place, star and undo a read mark to the one before', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);
      const category = await service.createCategory('Casa');

      await service.place(saved.id, category.id);
      await service.setStarred(saved.id, true);
      await service.setRead(saved.id, true);
      const undo = await service.setRead(saved.id, false);
      await undo();
      const item = await itemByUrl(service, URL_A);

      expect({ category: item.categoryId, starred: item.starred, read: item.read }).toEqual({
        category: category.id,
        starred: true,
        read: true,
      });
    });

    it('should place in a subcategory and send an item back to the inbox with null', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);
      const recetas = await service.createCategory('Recetas');
      const postres = await service.createCategory('Postres', recetas.id);

      await service.place(saved.id, postres.id);
      const placed = (await itemByUrl(service, URL_A)).categoryId;
      await service.place(saved.id, null);

      expect({ placed, back: (await itemByUrl(service, URL_A)).categoryId }).toEqual({
        placed: postres.id,
        back: null,
      });
    });

    it('should refuse to place in a category that does not exist', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);

      expect(await failure(service.place(saved.id, 'missing'))).toBe('ChangeError:failed');
      expect((await itemByUrl(service, URL_A)).categoryId).toBeNull();
    });

    it('should set a custom title, go back to the extracted one with null, and keep the note', async () => {
      const { backend, service, stash } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos.']));
      const saved = await service.save(URL_A);
      await stash.idle();

      await service.setTitle(saved.id, '  Mi despensa  ');
      await service.setNote(saved.id, 'Con ajo\nY cebolla');
      const edited = await service.getItem(saved.id);
      await service.setTitle(saved.id, null);
      const cleared = await service.getItem(saved.id);

      expect({
        edited: [edited?.title, edited?.customTitle, edited?.note],
        cleared: [cleared?.title, cleared?.customTitle, cleared?.note],
      }).toEqual({
        edited: ['Mi despensa', 'Mi despensa', 'Con ajo\nY cebolla'],
        cleared: ['La despensa', null, 'Con ajo\nY cebolla'],
      });
    });

    it('should send nothing readable to the server when it places, stars and edits', async () => {
      const { backend, service } = await signedUp();
      const saved = await service.save(URL_A);
      const category = await service.createCategory('Recetas secretas');
      const sub = await service.createCategory('Postres secretos', category.id);

      await service.place(saved.id, sub.id);
      await service.setStarred(saved.id, true);
      await service.setTitle(saved.id, 'Título muy privado');
      await service.setNote(saved.id, 'Nota muy privada');
      await service.setCategoryView(category.id, 'photos');

      const sent = JSON.stringify(backend.records.pushes);
      expect(backend.records.pushes.length).toBeGreaterThan(0);
      for (const secret of [
        'Recetas secretas',
        'Postres secretos',
        'Título muy privado',
        'Nota muy privada',
        'despensa',
      ]) {
        expect(sent).not.toContain(secret);
      }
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

      expect(await failure(service.setStarred(saved.id, true))).toBe('ChangeError:offline');
      expect(await failure(service.place(saved.id, null))).toBe('ChangeError:offline');
      expect(await failure(service.setTitle(saved.id, 'x'))).toBe('ChangeError:offline');
      expect(await failure(service.setNote(saved.id, 'x'))).toBe('ChangeError:offline');
      expect(await failure(service.setRead(saved.id, true))).toBe('ChangeError:offline');
      expect(await failure(service.deleteItem(saved.id))).toBe('ChangeError:offline');
    });

    it('should report a busy server and other failures apart', async () => {
      const { backend, service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await stash.idle();

      backend.records.nextError = { status: 429, code: 'RATE_LIMITED' };
      const busy = await failure(service.setStarred(saved.id, true));
      backend.records.nextError = { status: 413, code: 'QUOTA_EXCEEDED' };
      const quota = await failure(service.save(URL_B));

      expect({ busy, quota }).toEqual({
        busy: 'ChangeError:rate-limited',
        quota: 'ChangeError:failed',
      });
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

  describe('categories', () => {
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

    it('should create a subcategory with its parent and a default list view', async () => {
      const { service } = await signedUp();
      const recetas = await service.createCategory('Recetas');

      const postres = await service.createCategory('Postres', recetas.id);

      expect({ parent: postres.parentId, view: postres.view, root: recetas.parentId }).toEqual({
        parent: recetas.id,
        view: 'list',
        root: null,
      });
    });

    it('should allow the same name under different categories but reuse it in the same one', async () => {
      const { service } = await signedUp();
      const recetas = await service.createCategory('Recetas');
      const dev = await service.createCategory('Desarrollo');

      const first = await service.createCategory('Otros', recetas.id);
      const same = await service.createCategory(' otros ', recetas.id);
      const other = await service.createCategory('Otros', dev.id);
      const root = await service.createCategory('Otros');

      expect({
        reused: same.id === first.id,
        distinct: new Set([first.id, other.id, root.id]).size,
      }).toEqual({ reused: true, distinct: 3 });
    });

    it('should accept only one level of subcategories', async () => {
      const { service } = await signedUp();
      const recetas = await service.createCategory('Recetas');
      const postres = await service.createCategory('Postres', recetas.id);

      expect(await failure(service.createCategory('Tartas', postres.id))).toBe(
        'ChangeError:failed',
      );
      expect(await failure(service.createCategory('Huérfana', 'missing'))).toBe(
        'ChangeError:failed',
      );
      expect((await service.listCategories()).map((entry) => entry.name)).toEqual([
        'Recetas',
        'Postres',
      ]);
    });

    it('should reorder inside one level and refuse a mix of levels', async () => {
      const { service } = await signedUp();
      const recetas = await service.createCategory('Recetas');
      const dev = await service.createCategory('Desarrollo');
      const postres = await service.createCategory('Postres', recetas.id);
      const pasta = await service.createCategory('Pasta', recetas.id);

      await service.reorderCategories([pasta.id, postres.id]);
      const names = (await service.listCategories()).map((entry) => entry.name);

      expect(names.filter((name) => ['Pasta', 'Postres'].includes(name))).toEqual([
        'Pasta',
        'Postres',
      ]);
      expect(await failure(service.reorderCategories([recetas.id, postres.id]))).toBe(
        'ChangeError:failed',
      );
      expect(await failure(service.reorderCategories([dev.id]))).toBe('ChangeError:failed');
    });

    it('should send the items to the inbox and delete the subcategories with their category', async () => {
      const { service } = await signedUp();
      const first = await service.save(URL_A);
      const second = await service.save(URL_B);
      const recetas = await service.createCategory('Recetas');
      const postres = await service.createCategory('Postres', recetas.id);
      await service.place(first.id, recetas.id);
      await service.place(second.id, postres.id);

      await service.deleteCategory(recetas.id);

      expect({
        categories: await service.listCategories(),
        items: (await service.listItems()).map((item) => [item.id, item.categoryId]).sort(),
      }).toEqual({
        categories: [],
        items: [
          [first.id, null],
          [second.id, null],
        ].sort(),
      });
    });

    it('should bring back a deleted category with its subcategories and every item', async () => {
      const { service } = await signedUp();
      const first = await service.save(URL_A);
      const second = await service.save(URL_B);
      const recetas = await service.createCategory('Recetas');
      await service.setCategoryView(recetas.id, 'photos');
      const postres = await service.createCategory('Postres', recetas.id);
      await service.place(first.id, recetas.id);
      await service.place(second.id, postres.id);
      const before = await service.listCategories();

      const undo = await service.deleteCategory(recetas.id);
      const during = await service.listCategories();
      await undo();

      expect({
        during,
        categories: await service.listCategories(),
        items: (await service.listItems()).map((item) => [item.id, item.categoryId]).sort(),
      }).toEqual({
        during: [],
        categories: before,
        items: [
          [first.id, recetas.id],
          [second.id, postres.id],
        ].sort(),
      });
    });

    it('should fail the undo of a deleted category without a connection', async () => {
      const { backend, service } = await signedUp();
      const recetas = await service.createCategory('Recetas');
      const undo = await service.deleteCategory(recetas.id);
      backend.online = false;

      expect(await failure(undo())).toBe('ChangeError:offline');
    });

    it('should delete only a subcategory and leave its category and the items there', async () => {
      const { service } = await signedUp();
      const saved = await service.save(URL_A);
      const recetas = await service.createCategory('Recetas');
      const postres = await service.createCategory('Postres', recetas.id);
      await service.place(saved.id, postres.id);

      await service.deleteCategory(postres.id);

      expect({
        left: (await service.listCategories()).map((entry) => entry.name),
        item: (await itemByUrl(service, URL_A)).categoryId,
      }).toEqual({ left: ['Recetas'], item: null });
    });

    it('should read an unreadable link again and keep the title and the note', async () => {
      const { backend, service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await stash.idle();
      await service.setTitle(saved.id, 'Mi título');
      await service.setNote(saved.id, 'con ajo');
      const before = (await service.getItem(saved.id))?.status;
      const empty = await service.retryExtraction(saved.id);
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos.']));

      const found = await service.retryExtraction(saved.id);
      const detail = await service.getItem(saved.id);

      expect({ before, empty, found, status: detail?.status, title: detail?.title }).toEqual({
        before: 'unreadable',
        empty: false,
        found: true,
        status: 'ready',
        title: 'Mi título',
      });
      expect([detail?.note, detail?.summary]).toEqual(['con ajo', 'Garbanzos.']);
    });

    it('should fail asking again without connection or for an unknown item', async () => {
      const { backend, service, stash } = await signedUp();
      const saved = await service.save(URL_A);
      await stash.idle();
      backend.online = false;

      const offline = await failure(service.retryExtraction(saved.id));
      backend.online = true;
      backend.pages.set(URL_A, { status: 429, code: 'RATE_LIMITED' });

      expect({
        offline,
        busy: await failure(service.retryExtraction(saved.id)),
        unknown: await failure(service.retryExtraction('00000000-0000-4000-8000-000000000000')),
      }).toEqual({
        offline: 'ChangeError:offline',
        busy: 'ChangeError:failed',
        unknown: 'ChangeError:failed',
      });
    });

    it('should change how a category is shown', async () => {
      const { service } = await signedUp();
      const recetas = await service.createCategory('Recetas');

      await service.setCategoryView(recetas.id, 'photos');

      expect((await service.listCategories())[0]?.view).toBe('photos');
    });
  });

  describe('export and connection', () => {
    it('should export everything readable as JSON', async () => {
      const { backend, service, stash } = await signedUp();
      backend.pages.set(URL_A, webPage(URL_A, 'La despensa', ['Garbanzos.']));
      const saved = await service.save(URL_A);
      await stash.idle();
      const category = await service.createCategory('Casa');
      await service.place(saved.id, category.id);
      await service.setStarred(saved.id, true);
      await service.setNote(saved.id, 'con ajo');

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

    /** Writes what the previous version left: a tag and an item it had discarded with that tag. */
    async function addDiscarded({
      backend,
      stash,
      factory,
    }: Pick<Awaited<ReturnType<typeof signedUp>>, 'backend' | 'stash' | 'factory'>) {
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
    }

    it('should still export an item discarded in an earlier version, with its tag names', async () => {
      const { backend, service, stash, factory } = await signedUp();
      await addDiscarded({ backend, stash, factory });

      const data = JSON.parse(await (await service.exportAll()).text()) as {
        items: unknown[];
        discarded: { url: string; tags: string[] }[];
      };

      expect({
        items: data.items.length,
        discarded: data.discarded.map(({ url, tags }) => ({ url, tags })),
      }).toEqual({ items: 0, discarded: [{ url: URL_A, tags: ['cocina'] }] });
    });

    it('should count the discarded items, export only them and delete them for good', async () => {
      const { backend, service, stash, factory } = await signedUp();
      await service.save(URL_B);
      expect(await service.discardedCount()).toBe(0);
      await addDiscarded({ backend, stash, factory });

      expect(await service.discardedCount()).toBe(1);
      const data = JSON.parse(await (await service.exportDiscarded()).text()) as {
        discarded: { url: string; tags: string[] }[];
        items?: unknown;
      };
      expect({
        discarded: data.discarded.map(({ url, tags }) => ({ url, tags })),
        items: data.items,
      }).toEqual({ discarded: [{ url: URL_A, tags: ['cocina'] }], items: undefined });

      expect(await service.deleteDiscarded()).toBe(1);
      expect(await service.discardedCount()).toBe(0);
      expect((await service.listItems()).map((entry) => entry.url)).toEqual([URL_B]);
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
