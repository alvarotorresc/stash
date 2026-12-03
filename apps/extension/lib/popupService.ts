import type { Stash } from '@stash/client';
import { createThumbnailUrls, readHtml } from '@stash/client';
import { AccountApiError } from '@stash/core';
import type { ItemView } from '@stash/core/sync';
import type { SavedStatus } from '@stash/ui';
import type { PendingLinks } from './storage';
import {
  AccountError,
  toHttpUrl,
  type ItemDetail,
  type ListedItem,
  type PopupService,
  type SaveResult,
} from './service';
import { readActiveTab, type TabApi } from './tab';

/** Most links the list shows. */
const MAX_LISTED = 30;
/** The most of the link's text the popup keeps. */
const MAX_SUMMARY = 5000;

export interface PopupServiceDeps {
  stash: Stash;
  tabApi: TabApi;
  pending: PendingLinks;
  /**
   * Asks for access to the Stash host (a no-op prompt when it is already granted). It is the
   * first thing `login` does, so it runs inside the click that started it: Firefox treats the
   * host permissions of Manifest V3 as optional.
   */
  requestHostAccess: () => Promise<boolean>;
}

/** A failed password entry as the popup names it; anything unexpected passes as is. */
function accountError(failure: unknown): unknown {
  if (!(failure instanceof AccountApiError)) return failure;
  switch (failure.code) {
    case 'INVALID_CREDENTIALS':
      return new AccountError('invalid-credentials');
    case 'RATE_LIMITED':
      return new AccountError('rate-limited');
    case 'NETWORK_ERROR':
      return new AccountError('offline');
    default:
      return failure;
  }
}

const host = (url: string) => {
  const parsed = toHttpUrl(url);
  return parsed ? new URL(parsed).hostname.replace(/^www\./, '') : '';
};

const SOURCE_LABELS: Record<ItemView['source'], string> = {
  web: 'Web',
  x: 'X',
  reddit: 'Reddit',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};

/** Domain, subreddit or account, for example "r/askspain" or "@ana". */
function originOf(view: ItemView): string {
  const parsed = toHttpUrl(view.url);
  if (!parsed) return '';
  const [first, second] = new URL(parsed).pathname.split('/').filter(Boolean);
  if (view.source === 'reddit' && first === 'r' && second) return `r/${second}`;
  if (view.source === 'x' && first && first !== 'i') return `@${first}`;
  if (view.source === 'tiktok' && first?.startsWith('@') && first.length > 1) return first;
  return host(view.url);
}

function statusOf(view: ItemView): SavedStatus {
  if (view.queued) return 'queued';
  const { preview, content } = view;
  // Read, and nothing came back: not even a title.
  return preview !== null && !preview?.title && !preview?.description && !content?.text
    ? 'unreadable'
    : 'ready';
}

/** The decrypted thumbnail as an object URL when there is one, the color tone otherwise. */
function toListed(view: ItemView, src: string | undefined): ListedItem {
  return {
    id: view.id,
    title: view.title,
    origin: originOf(view),
    source: [SOURCE_LABELS[view.source], originOf(view)].filter(Boolean).join(', '),
    kind: view.type,
    status: statusOf(view),
    starred: view.starred,
    read: view.read,
    queued: view.queued,
    thumbnail: src ? { src, tone: 1 } : { tone: 1 },
  };
}

/**
 * The text the link brings: the extracted text, or the description when there is none. Plain
 * text, shown as text and never as markup.
 */
function summaryOf(view: ItemView): string {
  const text = view.content?.text.trim() || view.preview?.description?.trim() || '';
  return text.length > MAX_SUMMARY ? `${text.slice(0, MAX_SUMMARY - 1).trimEnd()}…` : text;
}

/** The popup's service over the real client: accounts, encrypted sync and the open tab's page. */
export function createPopupService(deps: PopupServiceDeps): PopupService {
  const { stash, tabApi, pending, requestHostAccess } = deps;
  let lastEmail: string | null = null;
  /** Object URLs of the thumbnails: in memory only, revoked on logout and for deleted items. */
  const thumbnails = createThumbnailUrls();

  /** The decrypted copy is ready once the cache is open. */
  const ready = () => stash.start();

  return {
    async getSession() {
      const session = await stash.session();
      lastEmail = session?.email ?? (await stash.lastEmail());
      if (!session) return null;
      // Opens the encrypted cache, then syncs in the background; a failure shows on the lists.
      await ready().catch(() => {});
      return { email: session.email };
    },

    lastEmail: () => lastEmail,

    async login(email, password) {
      // First, before any await: the permission prompt needs the user's click.
      // A failed request (a browser that refuses to ask for a declared host) is not a refusal:
      // if the access is really missing, the API call below fails and says so.
      const access = requestHostAccess().catch(() => true);
      if (!(await access)) throw new AccountError('no-access');
      try {
        await stash.login({ email, password });
      } catch (failure) {
        throw accountError(failure);
      }
    },

    async logout() {
      await stash.logout();
      thumbnails.clear();
      await pending.clear();
      lastEmail = null;
    },

    currentTab: () => readActiveTab(tabApi),

    async save(page): Promise<SaveResult> {
      const url = toHttpUrl(page.url);
      if (!url) throw new Error('Only web pages are saved');
      // The tab's HTML is read on the device; without it the proxy reads the link afterwards.
      const saved = await stash.save(url, page.html ? { read: readHtml(page.html, url) } : {});
      return {
        id: saved.id,
        url: saved.url,
        // The page's own title until the link is read.
        title: saved.title === saved.url ? page.title.trim() || saved.title : saved.title,
        domain: host(saved.url),
        starred: saved.starred,
        categoryId: saved.categoryId,
        thumbnail: { tone: 1 },
        alreadySaved: saved.alreadySaved,
      };
    },

    async savePendingLinks() {
      let saved = 0;
      for (const url of await pending.list()) {
        try {
          await stash.save(url);
        } catch {
          // Offline or the server failed: it stays for the next time the popup opens.
          break;
        }
        await pending.remove(url);
        saved += 1;
      }
      return saved;
    },

    async classify(id, { categoryId, starred }) {
      await stash.change((sync) => sync.classify(id, { categoryId, starred }));
    },

    async listCategories() {
      await ready();
      return stash.sync.listCategories().map(({ id, name, parentId }) => ({ id, name, parentId }));
    },

    async setRead(id, read) {
      await stash.change((sync) => sync.setRead(id, read));
    },

    async listItems() {
      await ready();
      const views = stash.sync.listItems();
      thumbnails.keepOnly(new Set(views.map((view) => view.id)));
      return views
        .filter((view) => !view.read)
        .slice(0, MAX_LISTED)
        .map((view) => toListed(view, thumbnails.of(view)));
    },

    async getItem(id): Promise<ItemDetail | null> {
      await ready();
      const view = stash.sync.getItem(id);
      const url = view && toHttpUrl(view.url);
      if (!view || !url) return null;
      return { ...toListed(view, thumbnails.of(view)), url, summary: summaryOf(view) };
    },
  };
}
