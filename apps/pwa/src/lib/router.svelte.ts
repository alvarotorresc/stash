/**
 * Hash routes: they work from the static host and from the service worker's
 * precached index without server rules.
 */

export type Route =
  | { name: 'inbox' }
  | { name: 'categories' }
  /** A category, a subcategory of it when `subId` is set, and only the unseen when `unseen` is. */
  | { name: 'category'; id: string; subId?: string; unseen?: boolean }
  | { name: 'all' }
  | { name: 'item'; id: string }
  | { name: 'manage' }
  | { name: 'settings' }
  | { name: 'login' }
  | { name: 'register' }
  | { name: 'recover' };

const STATIC: Record<string, Route> = {
  '': { name: 'inbox' },
  '/': { name: 'inbox' },
  '/categorias': { name: 'categories' },
  '/todo': { name: 'all' },
  '/categorias/gestionar': { name: 'manage' },
  '/ajustes': { name: 'settings' },
  '/entrar': { name: 'login' },
  '/crear-cuenta': { name: 'register' },
  '/recuperar': { name: 'recover' },
};

const UNSEEN = 'sin-ver';

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const item = /^\/ficha\/([^/]+)$/.exec(path);
  const itemId = item?.[1] === undefined ? null : decode(item[1]);
  if (itemId) return { name: 'item', id: itemId };
  const category = /^\/categoria\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  const id = category?.[1] === undefined ? null : decode(category[1]);
  if (id) {
    const subId = category?.[2] === undefined ? null : decode(category[2]);
    return {
      name: 'category',
      id,
      ...(subId ? { subId } : {}),
      ...(query === UNSEEN ? { unseen: true } : {}),
    };
  }
  return STATIC[path] ?? { name: 'inbox' };
}

export function pathOf(route: Route): string {
  if (route.name === 'item') return `/ficha/${encodeURIComponent(route.id)}`;
  if (route.name === 'category') {
    const sub = route.subId ? `/${encodeURIComponent(route.subId)}` : '';
    return `/categoria/${encodeURIComponent(route.id)}${sub}${route.unseen ? `?${UNSEEN}` : ''}`;
  }
  const entry = Object.entries(STATIC).find(([path, value]) => path && value.name === route.name);
  return entry?.[0] ?? '/';
}

interface HistoryState {
  /** Steps taken inside the app; Back leaves the app only at 0. */
  depth: number;
}

const depthOf = (state: unknown) => (state as HistoryState | null)?.depth ?? 0;

export class Router {
  route = $state<Route>(parseHash(location.hash));
  /** Closes the open sheet when the system Back is pressed. */
  #overlay: (() => void) | null = null;

  constructor() {
    // pushState fires neither event, so these only see Back, Forward and typed URLs.
    window.addEventListener('popstate', () => {
      this.route = parseHash(location.hash);
      const close = this.#overlay;
      this.#overlay = null;
      close?.();
    });
    window.addEventListener('hashchange', () => {
      this.route = parseHash(location.hash);
    });
  }

  go(route: Route) {
    const path = pathOf(route);
    if (location.hash.replace(/^#/, '') === path) return;
    this.#push(path);
    this.route = route;
  }

  /** Replaces the current screen (after signing in or out), without a Back step. */
  replace(route: Route) {
    history.replaceState(history.state, '', `#${pathOf(route)}`);
    this.route = route;
  }

  /** Back inside the app, or to the given screen when the app was opened there. */
  back(fallback: Route = { name: 'inbox' }) {
    if (depthOf(history.state) > 0) history.back();
    else this.replace(fallback);
  }

  /** A sheet opened: the system Back closes it instead of leaving the screen. */
  openOverlay(onback: () => void) {
    if (this.#overlay) return;
    this.#overlay = onback;
    this.#push(location.hash.replace(/^#/, '') || '/');
  }

  /** The sheet closed from the interface: drop its history step. */
  closeOverlay() {
    if (!this.#overlay) return;
    this.#overlay = null;
    history.back();
  }

  #push(path: string) {
    const state: HistoryState = { depth: depthOf(history.state) + 1 };
    history.pushState(state, '', `#${path}`);
  }
}
