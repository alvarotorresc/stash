import type { Priority } from '@stash/core';

export type { Priority };

/** Thumbnail placeholder tone when there is no saved image (--t1 to --t4). */
export type Tone = 1 | 2 | 3 | 4;

/** What was saved. "link" is a link that could not be read. */
export type SavedKind = 'reel' | 'video' | 'post' | 'article' | 'link';

/** Where a saved item stands: read normally, waiting offline, or unreadable. */
export type SavedStatus = 'ready' | 'queued' | 'unreadable';

export const KIND_LABELS: Record<SavedKind, string> = {
  reel: 'Reel',
  video: 'Vídeo',
  post: 'Post',
  article: 'Artículo',
  link: 'Enlace',
};

export interface CategoryOption {
  id: string;
  name: string;
}

export interface TagSuggestion {
  name: string;
  /** How many saved items use this tag. */
  count: number;
}

/** Labels for the three priorities, in display order. */
export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
};

/**
 * HTML that has already been sanitized by the caller. The kit renders it as
 * is and never sanitizes; the brand keeps raw strings from slipping in.
 */
export type SanitizedHtml = string & { readonly __brand: 'SanitizedHtml' };

export interface ImageData {
  src: string;
  alt: string;
}
