import { getContext, setContext } from 'svelte';
import type { UndoToastData } from '@stash/ui';
import { changeMessage } from './attempt';
import { feedback } from './feedback';
import { loadRecent, saveRecent, withRecent } from './recent';
import { Router } from './router.svelte';
import type { Category, Item, Session, StashService, Undo } from './service';
import { inbox } from './views';

/** Consecutive placements closer than this raise the pitch of the feedback one note each. */
const PLACE_STREAK_MS = 8000;

/** The place sheet: just shared, waiting offline, or placing an item already saved. */
export interface SheetState {
  variant: 'saved' | 'queued' | 'place';
  itemId: string;
  /** The shared link was already saved. */
  duplicate?: boolean;
}

interface UndoAction {
  id: UndoToastData['id'];
  undo: Undo;
}

/**
 * Reactive state shared by the screens. It reads through the service, keeps
 * the last copy for the screens to render, and reloads whenever the service
 * says something changed.
 */
export class AppState {
  readonly service: StashService;
  readonly router: Router;

  session = $state<Session | null>(null);
  /** The session check finished: until then nothing is shown. */
  ready = $state(false);
  items = $state<Item[]>([]);
  categories = $state<Category[]>([]);
  online = $state(true);
  /** First load of the data: true until the first answer arrives. */
  loading = $state(true);
  loadFailed = $state(false);

  /** Items without a category: the number on the Bandeja tab. */
  inboxCount = $derived(inbox(this.items).length);
  /** Where the user placed something lately, newest first. Kept on this device only. */
  recent = $state<string[]>(loadRecent());

  sheet = $state<SheetState | null>(null);
  toast = $state<UndoToastData | null>(null);
  /** Shown once after creating an account, before anything else. */
  recoveryCode = $state<string | null>(null);
  /** A link shared while signed out, saved after signing in. */
  pendingShare = $state<string | null>(null);
  /** Why the last change could not be made, until dismissed or the next one works. */
  failure = $state<string | null>(null);

  /** What Deshacer reverts: only the last action, like the toast. */
  #undo: UndoAction | null = null;
  #toastId = 0;
  #placeStep = 0;
  #lastPlaceAt = -Infinity;

  constructor(service: StashService, router = new Router()) {
    this.service = service;
    this.router = router;
    this.online = service.isOnline();
    service.subscribe(() => {
      this.online = service.isOnline();
      void this.refresh();
    });
  }

  /** Session first; then the data, if there is a session. */
  async start() {
    this.session = await this.service.getSession();
    this.ready = true;
    await this.refresh();
  }

  async refresh() {
    this.session = await this.service.getSession();
    if (!this.session) {
      this.items = [];
      this.categories = [];
      this.loading = true;
      return;
    }
    try {
      const [items, categories] = await Promise.all([
        this.service.listItems(),
        this.service.listCategories(),
      ]);
      this.items = items;
      this.categories = categories;
      this.loadFailed = false;
    } catch {
      this.loadFailed = true;
    } finally {
      this.loading = false;
    }
    if (this.pendingShare) {
      const url = this.pendingShare;
      this.pendingShare = null;
      await this.saveShared(url);
    }
  }

  item(id: string) {
    return this.items.find((item) => item.id === id);
  }

  categoryName(id: string | null) {
    return id ? this.categories.find((category) => category.id === id)?.name : undefined;
  }

  /** "Recetas › Postres" for a subcategory, the name for a category, undefined for none. */
  categoryPath(id: string | null) {
    const category = this.categories.find((entry) => entry.id === id);
    if (!category) return undefined;
    const parent = this.categories.find((entry) => entry.id === category.parentId);
    return parent ? `${parent.name} › ${category.name}` : category.name;
  }

  /**
   * Puts the item in a category (null: back to the inbox) and plays the placement feedback:
   * a note that climbs with each quick placement, and a flourish when the inbox is left empty.
   */
  async place(itemId: string, categoryId: string | null): Promise<boolean> {
    const wasInInbox = this.items.some((item) => item.id === itemId && item.categoryId === null);
    const done = await this.change(() => this.service.place(itemId, categoryId));
    if (!done || categoryId === null) return done;
    this.recent = withRecent(this.recent, categoryId);
    saveRecent(this.recent);
    // The list refreshes on its own after a change; here the answer is needed now.
    await this.refresh();
    const now = performance.now();
    this.#placeStep = now - this.#lastPlaceAt < PLACE_STREAK_MS ? this.#placeStep + 1 : 0;
    this.#lastPlaceAt = now;
    feedback('place', { step: this.#placeStep });
    if (wasInInbox && inbox(this.items).length === 0) feedback('inboxEmpty');
    return done;
  }

  /** Places the item and offers Deshacer, which sends it back to where it was. */
  async placeUndoable(itemId: string, categoryId: string): Promise<boolean> {
    const before = this.item(itemId)?.categoryId ?? null;
    const done = await this.place(itemId, categoryId);
    if (done) {
      const where = this.categoryPath(categoryId) ?? 'la categoría';
      this.#showUndo(`Colocado en ${where}`, () => this.service.place(itemId, before));
    }
    return done;
  }

  setStarred(itemId: string, starred: boolean): Promise<boolean> {
    return this.change(() => this.service.setStarred(itemId, starred));
  }

  /** Sharing already saves: the sheet only offers to place it. */
  async saveShared(url: string) {
    if (!this.session) {
      this.pendingShare = url;
      return;
    }
    try {
      const item = await this.service.save(url);
      feedback('save');
      this.openSheet({
        variant: item.queued ? 'queued' : 'saved',
        itemId: item.id,
        duplicate: item.alreadySaved,
      });
    } catch {
      feedback('error');
      this.failure = 'No se ha podido guardar el enlace. Vuelve a compartirlo en un momento.';
    }
  }

  /** Runs a change; on failure it tells why and returns false. */
  async change(run: () => Promise<unknown>): Promise<boolean> {
    try {
      await run();
      this.failure = null;
      return true;
    } catch (failure) {
      this.failure = changeMessage(failure);
      return false;
    }
  }

  dismissFailure() {
    this.failure = null;
  }

  openSheet(sheet: SheetState) {
    this.sheet = sheet;
    this.router.openOverlay(() => {
      this.sheet = null;
    });
  }

  closeSheet() {
    this.sheet = null;
    this.router.closeOverlay();
  }

  /** Marks it seen; returns false when it could not (the failure says why). */
  markRead(id: string): Promise<boolean> {
    return this.#withUndo('Marcado como visto', () => this.service.setRead(id, true));
  }

  /** Back to unseen. */
  markUnread(id: string): Promise<boolean> {
    return this.#withUndo('Marcado sin ver', () => this.service.setRead(id, false));
  }

  /** Deletes the item; Deshacer brings it back. */
  async discard(id: string): Promise<boolean> {
    const done = await this.#withUndo('Borrado', () => this.service.deleteItem(id));
    if (done) feedback('delete');
    return done;
  }

  /** Deletes the category; Deshacer brings it back with its subcategories and their items. */
  async discardCategory(id: string): Promise<boolean> {
    const done = await this.#withUndo('Categoría borrada', () => this.service.deleteCategory(id));
    if (done) feedback('delete');
    return done;
  }

  async #withUndo(message: string, run: () => Promise<Undo>): Promise<boolean> {
    let undo: Undo | undefined;
    const done = await this.change(async () => {
      undo = await run();
    });
    if (undo) this.#showUndo(message, undo);
    return done;
  }

  async undo(id: UndoToastData['id']) {
    const action = this.#undo?.id === id ? this.#undo : null;
    this.expire(id);
    if (action && (await this.change(action.undo))) feedback('undo');
  }

  expire(id: UndoToastData['id']) {
    if (this.#undo?.id === id) this.#undo = null;
    if (this.toast?.id === id) this.toast = null;
  }

  /** One toast at a time: a new one replaces the previous. */
  #showUndo(message: string, undo: Undo) {
    const id = ++this.#toastId;
    this.#undo = { id, undo };
    this.toast = { id, message };
  }

  async logout() {
    await this.service.logout();
    this.toast = null;
    this.failure = null;
    this.router.replace({ name: 'login' });
  }
}

const KEY = Symbol('stash-app');

export function provideApp(app: AppState) {
  setContext(KEY, app);
}

export function useApp(): AppState {
  const app = getContext<AppState | undefined>(KEY);
  if (!app) throw new Error('AppState is not provided');
  return app;
}
