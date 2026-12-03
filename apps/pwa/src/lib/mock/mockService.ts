import { KIND_LABELS, type PasswordStrength } from '@stash/ui';
import {
  AccountError,
  ChangeError,
  type Category,
  type Item,
  type ItemDetail,
  type ItemType,
  type Session,
  type Source,
  type StashService,
} from '../service';
import { SEED_ACCOUNT, SEED_CATEGORIES, seedItems } from './seed';

/**
 * In-memory StashService with example data. Nothing leaves the page and
 * nothing is encrypted: it exists so the screens can be built and tested
 * before the real client.
 */

const DAY = 86_400_000;
const MIN_PASSWORD = 10;
const COMMON_PASSWORDS = new Set([
  '1234567890',
  '0123456789',
  'contraseña',
  'contraseña1',
  'password123',
  'qwertyuiop',
  'asdfghjklñ',
  'iloveyou123',
  'aaaaaaaaaa',
]);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface MockOptions {
  /** Start with the session remembered on this device. */
  signedIn?: boolean;
  /** Delay of every call, to see the loading states. */
  latency?: number;
  /** Fixed clock for tests. */
  now?: () => number;
  /** Connection, by default the browser's. */
  online?: boolean;
  /** Items discarded in the previous version, by default a couple of examples. */
  discarded?: { url: string; title: string; source: Source; tags: string[] }[];
}

interface Account {
  email: string;
  password: string;
  recoveryCode: string;
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function sourceOf(url: URL): Source {
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'x.com' || host === 'twitter.com') return 'x';
  if (host.endsWith('reddit.com')) return 'reddit';
  if (host.endsWith('instagram.com')) return 'instagram';
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok';
  return 'web';
}

/** Links on these hosts give nothing when read, to see how the screens show it. */
const UNREADABLE_HOST = /^sin-lectura\./;
/** One whose path says it never reads, even asked again. */
const NEVER_READS = '/siempre';

function typeOf(url: URL, source: Source): ItemType {
  if (source === 'tiktok') return 'video';
  if (source === 'instagram') return url.pathname.startsWith('/reel') ? 'reel' : 'post';
  return source === 'web' ? 'article' : 'post';
}

function originOf(url: URL, source: Source): string {
  const parts = url.pathname.split('/').filter(Boolean);
  if (source === 'reddit' && parts[0] === 'r' && parts[1]) return `r/${parts[1]}`;
  if (source === 'x' && parts[0]) return `@${parts[0]}`;
  if (source === 'tiktok' && parts[0]?.startsWith('@')) return parts[0];
  return url.hostname.replace(/^www\./, '');
}

export function createMockService(options: MockOptions = {}): StashService {
  const now = options.now ?? (() => Date.now());
  const latency = options.latency ?? 0;
  const listeners = new Set<() => void>();

  let items: ItemDetail[] = seedItems(now());
  let categories: Category[] = SEED_CATEGORIES.map((category) => ({ ...category }));
  let accounts: Account[] = [{ ...SEED_ACCOUNT, recoveryCode: 'K7QF2M9XWD4R8HTNC3PV6YJBQ5LA' }];
  let session: Session | null =
    (options.signedIn ?? true)
      ? { email: SEED_ACCOUNT.email, rememberedUntil: new Date(now() + 30 * DAY) }
      : null;
  let remembered: string | null = session?.email ?? null;
  let online = options.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine);
  let nextId = 1;
  let discarded = options.discarded ?? [
    {
      url: 'https://www.example.com/viejo-1',
      title: 'Un guardado antiguo',
      source: 'web',
      tags: [],
    },
    {
      url: 'https://www.example.com/viejo-2',
      title: 'Otro guardado antiguo',
      source: 'web',
      tags: ['cocina'],
    },
  ];
  /** The title the page gave, to go back to when a custom one is cleared. */
  const extractedTitles = new Map<string, string>();

  const notify = () => listeners.forEach((listener) => listener());
  const wait = () =>
    latency > 0 ? new Promise<void>((resolve) => setTimeout(resolve, latency)) : Promise.resolve();

  function requireOnline() {
    if (!online) throw new AccountError('offline');
  }

  /** Changes to the data need the network, as with the real service. */
  function requireConnection() {
    if (!online) throw new ChangeError('offline');
  }

  function find(id: string) {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`Unknown item ${id}`);
    return item;
  }

  function card(detail: ItemDetail): Item {
    const { summary, ...item } = detail;
    void summary;
    return { ...item };
  }

  function findCategory(id: string) {
    const found = categories.find((category) => category.id === id);
    if (!found) throw new ChangeError('failed');
    return found;
  }

  function signIn(email: string) {
    session = { email, rememberedUntil: new Date(now() + 30 * DAY) };
    remembered = email;
  }

  function strength(password: string): PasswordStrength | null {
    if (!password) return null;
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      return { level: 0, blocked: true, message: 'Muy común: elige otra' };
    }
    if (password.length < MIN_PASSWORD) {
      return { level: 1, blocked: false, message: `Mínimo ${MIN_PASSWORD} caracteres` };
    }
    if (password.length < 14) return { level: 2, blocked: false, message: 'Aceptable' };
    if (password.length < 18) return { level: 3, blocked: false, message: 'Buena' };
    return { level: 4, blocked: false, message: 'Muy buena' };
  }

  function acceptable(password: string) {
    const result = strength(password);
    return password.length >= MIN_PASSWORD && !!result && !result.blocked;
  }

  function newRecoveryCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(28));
    return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
  }

  /** Uploading the queue: the link gets a source and a readable title. */
  function flushQueue() {
    for (const item of items) {
      if (!item.queued) continue;
      item.queued = false;
      item.status = 'ready';
      item.description = 'Vista previa de la página guardada.';
      item.summary = item.description;
    }
  }

  function setOnline(value: boolean) {
    if (online === value) return;
    online = value;
    if (online) flushQueue();
    notify();
  }

  if (typeof window !== 'undefined' && options.online === undefined) {
    window.addEventListener('online', () => setOnline(true));
    window.addEventListener('offline', () => setOnline(false));
  }

  return {
    async getSession() {
      await wait();
      return session ? { ...session } : null;
    },

    lastEmail: () => remembered,

    passwordStrength: strength,

    async register(email, password) {
      await wait();
      requireOnline();
      const normalized = email.trim().toLowerCase();
      if (!acceptable(password)) throw new AccountError('weak-password');
      if (accounts.some((account) => account.email === normalized)) {
        throw new AccountError('email-taken');
      }
      const recoveryCode = newRecoveryCode();
      accounts.push({ email: normalized, password, recoveryCode });
      signIn(normalized);
      notify();
      return { recoveryCode };
    },

    async login(email, password) {
      await wait();
      requireOnline();
      const normalized = email.trim().toLowerCase();
      const account = accounts.find((candidate) => candidate.email === normalized);
      if (!account || account.password !== password) {
        throw new AccountError('invalid-credentials');
      }
      signIn(normalized);
      notify();
    },

    async recover(email, recoveryCode, newPassword) {
      await wait();
      requireOnline();
      const normalized = email.trim().toLowerCase();
      const code = recoveryCode.replace(/\s+/g, '').toUpperCase();
      const account = accounts.find((candidate) => candidate.email === normalized);
      if (!account || account.recoveryCode !== code) throw new AccountError('invalid-code');
      if (!acceptable(newPassword)) throw new AccountError('weak-password');
      account.password = newPassword;
      account.recoveryCode = newRecoveryCode();
      signIn(normalized);
      notify();
      return { recoveryCode: account.recoveryCode };
    },

    async changePassword(currentPassword, newPassword) {
      await wait();
      requireOnline();
      const account = accounts.find((candidate) => candidate.email === session?.email);
      if (!account || account.password !== currentPassword) {
        throw new AccountError('wrong-password');
      }
      if (!acceptable(newPassword)) throw new AccountError('weak-password');
      account.password = newPassword;
    },

    async logout() {
      await wait();
      session = null;
      notify();
    },

    async deleteAccount(password) {
      await wait();
      requireOnline();
      const account = accounts.find((candidate) => candidate.email === session?.email);
      if (!account || account.password !== password) throw new AccountError('wrong-password');
      accounts = accounts.filter((candidate) => candidate !== account);
      items = [];
      categories = [];
      session = null;
      remembered = null;
      notify();
    },

    async listItems() {
      await wait();
      return items.map(card);
    },

    async getItem(id) {
      await wait();
      const item = items.find((candidate) => candidate.id === id);
      return item ? structuredClone(item) : null;
    },

    async save(rawUrl) {
      await wait();
      const url = new URL(rawUrl);
      const existing = items.find((item) => item.url === url.href);
      if (existing) return { ...card(existing), alreadySaved: true };
      const source = sourceOf(url);
      const display = `${url.hostname.replace(/^www\./, '')}${url.pathname}`.replace(/\/$/, '');
      const unreadable = online && UNREADABLE_HOST.test(url.hostname);
      const item: ItemDetail = {
        id: `item-new-${nextId++}`,
        url: url.href,
        title: display,
        source,
        origin: originOf(url, source),
        type: typeOf(url, source),
        typeLabel: KIND_LABELS[typeOf(url, source)],
        customTitle: null,
        description: online && !unreadable ? 'Vista previa de la página guardada.' : '',
        summary: online && !unreadable ? 'Vista previa de la página guardada.' : '',
        status: !online ? 'queued' : unreadable ? 'unreadable' : 'ready',
        starred: false,
        categoryId: null,
        note: '',
        read: false,
        savedAt: now(),
        readAt: null,
        queued: !online,
        thumbnail: { tone: ((nextId % 4) + 1) as 1 | 2 | 3 | 4 },
      };
      items = [item, ...items];
      notify();
      return { ...card(item), alreadySaved: false };
    },

    async place(id, categoryId) {
      await wait();
      requireConnection();
      const item = find(id);
      if (categoryId !== null) findCategory(categoryId);
      item.categoryId = categoryId;
      notify();
    },

    async setStarred(id, starred) {
      await wait();
      requireConnection();
      find(id).starred = starred;
      notify();
    },

    async setTitle(id, title) {
      await wait();
      requireConnection();
      const item = find(id);
      if (!extractedTitles.has(id)) extractedTitles.set(id, item.title);
      const custom = title?.trim() || null;
      item.customTitle = custom;
      item.title = custom ?? extractedTitles.get(id) ?? item.title;
      notify();
    },

    async setNote(id, note) {
      await wait();
      requireConnection();
      find(id).note = note;
      notify();
    },

    async setRead(id, read) {
      await wait();
      requireConnection();
      const item = find(id);
      const before = { read: item.read, readAt: item.readAt };
      item.read = read;
      item.readAt = read ? now() : null;
      notify();
      return async () => {
        await wait();
        requireConnection();
        const again = find(id);
        again.read = before.read;
        again.readAt = before.readAt;
        notify();
      };
    },

    async deleteItem(id) {
      await wait();
      requireConnection();
      const index = items.findIndex((candidate) => candidate.id === id);
      const removed = find(id);
      items = items.filter((candidate) => candidate !== removed);
      notify();
      return async () => {
        await wait();
        requireConnection();
        items = [...items.slice(0, index), removed, ...items.slice(index)];
        notify();
      };
    },

    async retryExtraction(id) {
      await wait();
      requireConnection();
      const item = find(id);
      if (item.queued || new URL(item.url).pathname.startsWith(NEVER_READS)) return false;
      // Like the real one: the page gives its own title; the one the person typed stays.
      extractedTitles.set(id, 'Página leída de nuevo');
      item.title = item.customTitle ?? 'Página leída de nuevo';
      item.description = 'Vista previa de la página guardada.';
      item.summary = item.description;
      item.status = 'ready';
      notify();
      return true;
    },

    async listCategories() {
      await wait();
      // Like the real one: by position (a stable sort keeps the creation order among equals).
      return [...categories].sort((a, b) => a.order - b.order).map((category) => ({ ...category }));
    },

    async createCategory(name, parentId = null) {
      await wait();
      requireConnection();
      const trimmed = name.trim();
      if (!trimmed) throw new ChangeError('failed');
      if (parentId !== null && findCategory(parentId).parentId !== null) {
        // A single level: a subcategory cannot have subcategories.
        throw new ChangeError('failed');
      }
      const siblings = categories.filter((category) => category.parentId === parentId);
      const existing = siblings.find((category) => fold(category.name) === fold(trimmed));
      if (existing) return { ...existing };
      const created: Category = {
        id: `cat-new-${nextId++}`,
        name: trimmed,
        parentId,
        view: 'list',
        order: siblings.length === 0 ? 0 : Math.max(...siblings.map((entry) => entry.order)) + 1,
      };
      categories = [...categories, created];
      notify();
      return { ...created };
    },

    async renameCategory(id, name) {
      await wait();
      requireConnection();
      const trimmed = name.trim();
      if (!trimmed) throw new ChangeError('failed');
      findCategory(id).name = trimmed;
      notify();
    },

    async reorderCategories(ids) {
      await wait();
      requireConnection();
      const first = findCategory(ids[0] ?? '');
      const siblings = categories.filter((category) => category.parentId === first.parentId);
      const valid =
        ids.length === siblings.length &&
        new Set(ids).size === ids.length &&
        siblings.every((category) => ids.includes(category.id));
      if (!valid) throw new ChangeError('failed');
      ids.forEach((id, order) => {
        findCategory(id).order = order;
      });
      notify();
    },

    async deleteCategory(id) {
      await wait();
      requireConnection();
      findCategory(id);
      const doomed = new Set([
        id,
        ...categories.filter((entry) => entry.parentId === id).map((entry) => entry.id),
      ]);
      const removed = categories.filter((category) => doomed.has(category.id));
      const moved = items
        .filter((item) => item.categoryId && doomed.has(item.categoryId))
        .map((item) => ({ id: item.id, categoryId: item.categoryId }));
      categories = categories.filter((category) => !doomed.has(category.id));
      for (const item of items)
        if (item.categoryId && doomed.has(item.categoryId)) item.categoryId = null;
      notify();
      return async () => {
        await wait();
        requireConnection();
        categories = [...categories, ...removed.map((category) => ({ ...category }))];
        for (const { id: itemId, categoryId } of moved) {
          // An item deleted or placed elsewhere since stays as it is.
          const item = items.find((candidate) => candidate.id === itemId);
          if (item && item.categoryId === null) item.categoryId = categoryId;
        }
        notify();
      };
    },

    async setCategoryView(id, view) {
      await wait();
      requireConnection();
      findCategory(id).view = view;
      notify();
    },

    async exportAll() {
      await wait();
      const data = { items, categories, exportedAt: new Date(now()).toISOString() };
      return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    },

    async discardedCount() {
      await wait();
      return discarded.length;
    },

    async exportDiscarded() {
      await wait();
      const data = { exportedAt: new Date(now()).toISOString(), discarded };
      return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    },

    async deleteDiscarded() {
      await wait();
      requireConnection();
      const count = discarded.length;
      discarded = [];
      notify();
      return count;
    },

    isOnline: () => online,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
