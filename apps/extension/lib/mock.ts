import {
  AccountError,
  type CategoryOption,
  type ListedItem,
  type ItemDetail,
  type Page,
  type PopupService,
  type SavedItem,
} from './service';

/** In-memory popup service with example data. Nothing leaves the extension. */

export interface MockPopupOptions {
  signedIn?: boolean;
  /** Links picked from the context menu while signed out. */
  pendingLinks?: string[];
  /** The page in the active tab. */
  tab?: Page | null;
  latency?: number;
}

const ACCOUNT = { email: 'maria@ejemplo.com', password: 'calabaza-asada-2026' };

export const EXAMPLE_TAB: Page = {
  url: 'https://lacocinaordenada.es/organizar-la-despensa',
  title: 'Cómo organizar la despensa para no tirar comida',
};

export function createMockPopupService(options: MockPopupOptions = {}): PopupService {
  const latency = options.latency ?? 0;
  const accounts = [{ ...ACCOUNT }];
  let session: { email: string } | null =
    (options.signedIn ?? true) ? { email: ACCOUNT.email } : null;
  const tab = options.tab === undefined ? EXAMPLE_TAB : options.tab;
  const items: SavedItem[] = [];
  const pendingLinks = [...(options.pendingLinks ?? [])];
  const categories: CategoryOption[] = [
    { id: 'cat-trabajo', name: 'Trabajo', parentId: null },
    { id: 'cat-casa', name: 'Casa', parentId: null },
    { id: 'cat-recetas', name: 'Recetas', parentId: null },
    { id: 'cat-postres', name: 'Postres', parentId: 'cat-recetas' },
    { id: 'cat-cenas', name: 'Cenas', parentId: 'cat-recetas' },
    { id: 'cat-madrid', name: 'Madrid', parentId: null },
  ];
  /** Ids of the items marked as seen. */
  const seen = new Set<string>();

  const listed = (item: SavedItem): ListedItem => ({
    id: item.id,
    title: item.title,
    origin: item.domain,
    source: `Web, ${item.domain}`,
    kind: 'article',
    status: 'ready',
    starred: item.starred,
    read: seen.has(item.id),
    queued: false,
    thumbnail: item.thumbnail,
  });

  const wait = () =>
    latency > 0 ? new Promise<void>((resolve) => setTimeout(resolve, latency)) : Promise.resolve();

  const service: PopupService = {
    async getSession() {
      await wait();
      return session;
    },
    lastEmail: () => session?.email ?? null,
    async login(email, password) {
      await wait();
      const account = accounts.find((a) => a.email === email.trim().toLowerCase());
      if (!account || account.password !== password) {
        throw new AccountError('invalid-credentials');
      }
      session = { email: account.email };
    },
    async logout() {
      await wait();
      session = null;
      pendingLinks.length = 0;
    },
    async savePendingLinks() {
      await wait();
      const count = pendingLinks.length;
      for (const url of pendingLinks.splice(0)) await service.save({ url, title: url });
      return count;
    },
    async currentTab() {
      await wait();
      return tab;
    },
    async save(page) {
      await wait();
      const existing = items.find((item) => item.url === page.url);
      if (existing) return { ...existing, alreadySaved: true };
      const url = new URL(page.url);
      const item: SavedItem = {
        id: `item-${items.length + 1}`,
        url: url.href,
        title: page.title.trim() || url.href,
        domain: url.hostname.replace(/^www\./, ''),
        starred: false,
        categoryId: null,
        thumbnail: { tone: 1 },
      };
      items.push(item);
      return { ...item, alreadySaved: false };
    },
    async classify(id, change) {
      await wait();
      const item = items.find((candidate) => candidate.id === id);
      if (!item) throw new Error(`Unknown item ${id}`);
      if (change.starred !== undefined) item.starred = change.starred;
      if (change.categoryId !== undefined) item.categoryId = change.categoryId;
    },
    async listItems() {
      await wait();
      return items.filter((item) => !seen.has(item.id)).map(listed);
    },
    async setRead(id, read) {
      await wait();
      if (!items.some((candidate) => candidate.id === id)) throw new Error(`Unknown item ${id}`);
      if (read) seen.add(id);
      else seen.delete(id);
    },
    async getItem(id): Promise<ItemDetail | null> {
      await wait();
      const item = items.find((candidate) => candidate.id === id);
      if (!item) return null;
      return {
        ...listed(item),
        url: item.url,
        summary: 'Texto de ejemplo del artículo.',
      };
    },
    async listCategories() {
      await wait();
      return categories.map((category) => ({ ...category }));
    },
  };
  return service;
}
