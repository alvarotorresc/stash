import type { PasswordStrength, Tone } from '@stash/ui';

/**
 * Everything the screens need from Stash. Screens only talk to this interface:
 * the real service (`real/realService.ts`, over encryption, sync and the local
 * cache) implements it, and so does the in-memory mock for tests and design.
 */

export type Source = 'web' | 'x' | 'reddit' | 'instagram' | 'tiktok';
export type ItemType = 'reel' | 'video' | 'post' | 'article';
/** How a category shows its items. */
export type CategoryViewMode = 'list' | 'photos';

/** A category, or a subcategory when `parentId` is set. There is a single level. */
export interface Category {
  id: string;
  name: string;
  /** The category it hangs from; null for a top-level one. */
  parentId: string | null;
  view: CategoryViewMode;
  /** Position among its siblings: lower comes first. */
  order: number;
}

/** What the card shows: ready, saved offline and waiting to upload, or a link that gave nothing. */
export type ItemStatus = 'ready' | 'queued' | 'unreadable';

/** What a card needs. Cheap: it is built for every saved item. */
export interface Item {
  id: string;
  url: string;
  /** What to show: the user's title, the page's, or the URL until the page is read. */
  title: string;
  /** The title the user typed; null shows the extracted one again. */
  customTitle: string | null;
  source: Source;
  /** Domain, subreddit or account, for example "r/askspain". */
  origin: string;
  type: ItemType;
  /** Type in Spanish: Reel, Vídeo, Post or Artículo. */
  typeLabel: string;
  /** One or two lines of what the link says, as plain text; empty when it says nothing. */
  description: string;
  /** Marked as important. */
  starred: boolean;
  /** A category or a subcategory; null means it is in the inbox. */
  categoryId: string | null;
  /** The user's own text. */
  note: string;
  read: boolean;
  /** Milliseconds since the epoch. */
  savedAt: number;
  /** When it was marked read (milliseconds); null while unread, or if the date was not kept. */
  readAt: number | null;
  /** Saved offline, waiting to upload and to be read. */
  queued: boolean;
  status: ItemStatus;
  thumbnail: { src?: string; tone: Tone };
}

/** What the detail screen needs on top of the card. */
export interface ItemDetail extends Item {
  /**
   * The text the link brings (the caption of a reel, the text of a post or an article), plain
   * text with its line breaks and at most 5000 characters. Show it as text, never as HTML.
   */
  summary: string;
}

/** What saving a link ends in: `alreadySaved` when it was already in Stash and nothing was created. */
export type SavedItem = Item & { alreadySaved: boolean };

export interface Session {
  email: string;
  /** The device remembers the session until this date. */
  rememberedUntil: Date;
}

export type AccountErrorCode =
  | 'invalid-credentials'
  | 'email-taken'
  | 'registration-closed'
  | 'weak-password'
  | 'invalid-code'
  | 'wrong-password'
  | 'rate-limited'
  | 'offline';

export class AccountError extends Error {
  readonly code: AccountErrorCode;

  constructor(code: AccountErrorCode) {
    super(code);
    this.name = 'AccountError';
    this.code = code;
  }
}

/** Reverts a change; like any change, it needs the network. */
export type Undo = () => Promise<void>;

export type ChangeErrorCode = 'offline' | 'rate-limited' | 'failed';

/** A change to the saved data that could not be made. */
export class ChangeError extends Error {
  readonly code: ChangeErrorCode;

  constructor(code: ChangeErrorCode) {
    super(code);
    this.name = 'ChangeError';
    this.code = code;
  }
}

export interface StashService {
  // Session and account.
  getSession(): Promise<Session | null>;
  /** Email of the last session on this device, to unlock without typing it. */
  lastEmail(): string | null;
  passwordStrength(password: string): PasswordStrength | null;
  /** Creates the account and signs in. Returns the recovery code, shown once. */
  register(email: string, password: string): Promise<{ recoveryCode: string }>;
  login(email: string, password: string): Promise<void>;
  /**
   * Sets a new password with the recovery code and signs in. The old code stops
   * working: the new one is returned to show once.
   */
  recover(
    email: string,
    recoveryCode: string,
    newPassword: string,
  ): Promise<{ recoveryCode: string }>;
  /** Needs the current password; other devices are signed out. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Signs out and clears the local copy on this device. */
  logout(): Promise<void>;
  deleteAccount(password: string): Promise<void>;

  // Items.
  listItems(): Promise<Item[]>;
  getItem(id: string): Promise<ItemDetail | null>;
  /**
   * Saves a link; offline it waits in the queue (queued: true). A link already saved creates
   * nothing: the existing item comes back with `alreadySaved: true`.
   */
  save(url: string): Promise<SavedItem>;
  /**
   * Puts the item in a category or a subcategory, which takes it out of the inbox. `null` sends
   * it back to the inbox. An unknown category fails with `ChangeError('failed')`.
   */
  place(itemId: string, categoryId: string | null): Promise<void>;
  /** Marks read or unread. Returns the undo, which restores the previous mark. */
  setRead(itemId: string, read: boolean): Promise<Undo>;
  setStarred(itemId: string, starred: boolean): Promise<void>;
  /** Sets the title; `null` (or empty text) goes back to the extracted one. */
  setTitle(itemId: string, title: string | null): Promise<void>;
  setNote(itemId: string, note: string): Promise<void>;
  /** Deletes the item. Returns the undo, which brings it back. */
  deleteItem(itemId: string): Promise<Undo>;
  /**
   * Asks again for the page of a link that could not be read, the way saving does. Resolves
   * `true` when something came back: the title, description, image and type are updated, never
   * the title the person typed nor the note. `false` when the page still gives nothing. Fails
   * with `ChangeError` without connection or when the proxy is busy or failing.
   */
  retryExtraction(itemId: string): Promise<boolean>;

  // Categories: every level in one list, in order. Build the tree with `categoryTree`.
  listCategories(): Promise<Category[]>;
  /**
   * Creates a category, or a subcategory under `parentId` (which must be a top-level category).
   * One with the same name at the same level already exists: that one comes back.
   */
  createCategory(name: string, parentId?: string | null): Promise<Category>;
  renameCategory(id: string, name: string): Promise<void>;
  /** The new order of one level: every id of its siblings, once, most important first. */
  reorderCategories(ids: string[]): Promise<void>;
  /**
   * Deletes the category and its subcategories. Their items go back to the inbox; none is
   * deleted. Returns the undo, which brings back the categories (name, order, view, parent) and
   * puts each item back where it was.
   */
  deleteCategory(id: string): Promise<Undo>;
  setCategoryView(id: string, view: CategoryViewMode): Promise<void>;

  /** Everything the account holds, as a file. */
  exportAll(): Promise<Blob>;

  /**
   * Items discarded in the previous version. They are hidden, not deleted: they stay until the
   * person confirms `deleteDiscarded`.
   */
  discardedCount(): Promise<number>;
  /** Only those, as a file in the same format as `exportAll` uses for them. */
  exportDiscarded(): Promise<Blob>;
  /** Deletes them for good; resolves with how many were deleted. */
  deleteDiscarded(): Promise<number>;

  // Connection.
  isOnline(): boolean;
  /** Called after any change (data, session or connection). Returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}
