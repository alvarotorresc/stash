import type { SavedKind, SavedStatus, Tone } from '@stash/ui';

/**
 * What the popup needs from Stash. Smaller than the PWA's service: the popup signs in, saves
 * the open page, classifies it and lists and reads what is saved. `popupService.ts` implements
 * it over the real client; `mock.ts` is an in-memory example for the component tests.
 */

export interface MetaTag {
  /** The `name` or `property` attribute, lower case. */
  key: string;
  content: string;
}

export interface Page {
  url: string;
  title: string;
  /**
   * HTML of the open tab, for reader mode on the device. Absent when the page could not be read
   * (browser pages, stores, PDF viewer) or was too large; the service then extracts it from the URL.
   */
  html?: string;
  /** Meta tags of the open tab, kept even when the HTML was too large to send. */
  meta?: MetaTag[];
}

export interface SavedItem {
  id: string;
  url: string;
  title: string;
  /** Domain shown under the title. */
  domain: string;
  /** Marked as important. */
  starred: boolean;
  categoryId: string | null;
  thumbnail: { src?: string; tone: Tone };
}

export interface Classification {
  starred?: boolean;
  categoryId?: string | null;
}

/** An item just saved: `alreadySaved` when that link was already in Stash and nothing was created. */
export interface SaveResult extends SavedItem {
  alreadySaved: boolean;
}

/** A category or a subcategory, as the destination chips need it. */
export interface CategoryOption {
  id: string;
  name: string;
  /** Null for a top-level category. */
  parentId: string | null;
}

/** A saved link as the list shows it. */
export interface ListedItem {
  id: string;
  title: string;
  /** Domain, subreddit or account shown under the title. */
  origin: string;
  /** Where it came from, for example "Reddit, r/askspain". */
  source: string;
  kind: SavedKind;
  status: SavedStatus;
  starred: boolean;
  /** Seen. */
  read: boolean;
  /** Saved without connection and waiting to upload. */
  queued: boolean;
  thumbnail: { src?: string; tone: Tone };
}

export interface ItemDetail extends ListedItem {
  /** An http(s) address: the only kind that may become an `href`. */
  url: string;
  /** The text the link brings, as plain text with its line breaks; empty when it brings none. */
  summary: string;
}

export type AccountErrorCode = 'invalid-credentials' | 'rate-limited' | 'offline' | 'no-access';

export class AccountError extends Error {
  readonly code: AccountErrorCode;

  constructor(code: AccountErrorCode) {
    super(code);
    this.name = 'AccountError';
    this.code = code;
  }
}

export interface PopupService {
  /** The session when the data key is unlocked too; null means "ask for the password". */
  getSession(): Promise<{ email: string } | null>;
  lastEmail(): string | null;
  login(email: string, password: string): Promise<void>;
  /** Closes the session and forgets the data key, the cache, the queue and waiting links. */
  logout(): Promise<void>;
  /** The page open in the active tab, or null when there is none. */
  currentTab(): Promise<Page | null>;
  save(page: Page): Promise<SaveResult>;
  /**
   * Saves the links picked from the context menu while there was no session, and returns how
   * many it saved. A link that fails stays for the next time.
   */
  savePendingLinks(): Promise<number>;
  classify(id: string, change: Classification): Promise<void>;
  /** Every category and subcategory, in the order the drawer shows them. */
  listCategories(): Promise<CategoryOption[]>;
  /** Marks a link as seen or not seen. */
  setRead(id: string, read: boolean): Promise<void>;
  /** Links not seen yet, newest first. */
  listItems(): Promise<ListedItem[]>;
  getItem(id: string): Promise<ItemDetail | null>;
}

/** The value as an http(s) URL, or null: only web pages are saved. */
export function toHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
