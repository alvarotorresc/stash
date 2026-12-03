<script lang="ts">
  import type { Snippet } from 'svelte';
  import Highlight from './Highlight.svelte';
  import Icon from './icons/Icon.svelte';
  import type { IconName } from './icons/icons';
  import { KIND_LABELS, type SavedKind, type SavedStatus } from './types';

  interface Props {
    /** list: thumbnail beside the text. grid: square photo, for photo shelves. */
    variant?: 'list' | 'grid';
    kind: SavedKind;
    title: string;
    /** Two lines at most. List variant only. */
    description?: string;
    /** Where it came from, for example "Instagram, @account". */
    source: string;
    /** When it was saved, already formatted ("hace 2 h"). List variant only. */
    date?: string;
    /** Saved image, already decrypted (for example a blob URL). */
    image?: string;
    /** Letter for the tile shown when a ready item has no image. */
    initial?: string;
    /** Seen items fade into the background and lose the blue dot. */
    seen?: boolean;
    important?: boolean;
    /** queued: waiting to upload offline. unreadable: the link could not be read. */
    status?: SavedStatus;
    /** Opens the detail: the title and, in the list, the rest of the card. */
    onopen: () => void;
    /** Opens the original outside the app: the thumbnail or photo. */
    onopenoriginal?: () => void;
    ontoggleseen: (seen: boolean) => void;
    /** The seen mark cannot be changed now (for example, offline). Stays focusable; ignores presses. */
    markUnavailable?: boolean;
    /** Words to show in bold in the title and the description, for example the search. */
    highlight?: string;
    /** Retry reading an unreadable link. */
    onretry?: () => void;
    /** Extra content under the text, for example a place button. */
    footer?: Snippet;
  }

  let {
    variant = 'list',
    kind,
    title,
    description,
    source,
    date,
    image,
    initial,
    seen = false,
    important = false,
    status = 'ready',
    onopen,
    onopenoriginal,
    ontoggleseen,
    markUnavailable = false,
    highlight = '',
    onretry,
    footer,
  }: Props = $props();

  const KIND_ICONS: Record<SavedKind, IconName> = {
    reel: 'reel',
    video: 'video',
    post: 'post',
    article: 'article',
    link: 'unlink',
  };

  const ready = $derived(status === 'ready');
  const typeIcon = $derived<IconName>(status === 'queued' ? 'cloud_off' : KIND_ICONS[kind]);
  const typeLabel = $derived(status === 'queued' ? 'En cola' : KIND_LABELS[kind]);
  const tile = $derived(!image && ready && !!initial);
  const bare = $derived(!image && !tile);
  const canOpenOriginal = $derived(ready && !!onopenoriginal);
</script>

{#snippet picture()}
  {#if image}
    <img src={image} alt="" />
  {:else if tile}
    <span class="letter">{initial}</span>
  {:else}
    <Icon name={ready ? KIND_ICONS[kind] : 'cloud_off'} />
  {/if}
{/snippet}

{#snippet mark()}
  <button
    type="button"
    class="mark"
    aria-pressed={seen}
    aria-disabled={markUnavailable || undefined}
    aria-label="Visto: {title}"
    onclick={() => {
      if (!markUnavailable) ontoggleseen(!seen);
    }}
  >
    <Icon name={seen ? 'check_circle' : 'circle'} size={variant === 'grid' ? 22 : 26} />
  </button>
{/snippet}

{#if variant === 'grid'}
  <li class="card grid" class:seen class:unseen={!seen}>
    <div class="photo" class:bare class:tile>
      {@render picture()}
      {#if canOpenOriginal}
        <button
          type="button"
          class="original"
          aria-label="Abrir el original: {title}"
          onclick={onopenoriginal}
        ></button>
      {/if}
      <span class="badge type"><Icon name={typeIcon} size={18} />{typeLabel}</span>
      {#if important}
        <span class="badge star">
          <Icon name="star" size={18} filled /><span class="visually-hidden">Importante</span>
        </span>
      {/if}
      {#if canOpenOriginal}
        <span class="badge ext" aria-hidden="true"><Icon name="external" size={15} /></span>
      {/if}
      {@render mark()}
    </div>
    <div class="text">
      <i class="dot" aria-hidden="true"></i>
      <h3 class="title">
        <button type="button" class="open" onclick={onopen}
          ><Highlight text={title} query={highlight} /></button
        >
      </h3>
    </div>
    <p class="origin">{source}</p>
    {#if status === 'unreadable' && onretry}
      <button type="button" class="retry" onclick={onretry}>Reintentar lectura</button>
    {/if}
    {#if footer}<div class="footer">{@render footer()}</div>{/if}
  </li>
{:else}
  <li class="card list" class:seen class:unseen={!seen} class:broken={!ready}>
    <div class="inner">
      <span class="gutter"><i class="dot" aria-hidden="true"></i></span>
      {#if canOpenOriginal}
        <button
          type="button"
          class="thumb"
          class:bare
          class:tile
          aria-label="Abrir el original: {title}"
          onclick={onopenoriginal}
        >
          {@render picture()}
          <span class="badge ext" aria-hidden="true"><Icon name="external" size={15} /></span>
        </button>
      {:else}
        <span class="thumb" class:bare class:tile aria-hidden="true">{@render picture()}</span>
      {/if}
      <div class="body">
        <div class="meta">
          <Icon name={typeIcon} size={18} />
          <span class:queue={status === 'queued'}>{typeLabel}</span>
          {#if important}
            <span class="important">
              <Icon name="star" size={18} filled /><span class="visually-hidden">Importante</span>
            </span>
          {/if}
        </div>
        <h3 class="title">
          <button type="button" class="open" onclick={onopen}
            ><Highlight text={title} query={highlight} /></button
          >
        </h3>
        {#if description}<p class="desc"><Highlight text={description} query={highlight} /></p>{/if}
        {#if status === 'unreadable' && onretry}
          <button type="button" class="retry" onclick={onretry}>Reintentar lectura</button>
        {/if}
        <div class="origin">
          <span>{source}</span>
          {#if date}<span>{date}</span>{/if}
        </div>
        {#if footer}<div class="footer">{@render footer()}</div>{/if}
      </div>
      {@render mark()}
    </div>
  </li>
{/if}

<style>
  .card {
    position: relative;
    list-style: none;
    min-width: 0;
    color: var(--ink);
  }
  .dot {
    display: block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: transparent;
  }
  .unseen .dot {
    background: var(--unseen);
  }
  /* Seen and unseen change state in place: colour and opacity only, no movement. */
  .dot,
  .list .inner,
  .grid,
  .title,
  .mark,
  img,
  .letter {
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      opacity var(--dur-fast) var(--ease-out),
      filter var(--dur-fast) var(--ease-out),
      transform var(--dur-press) var(--ease-out);
  }
  .mark[aria-disabled='true'] {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .title {
    margin: 0;
    font: 700 var(--fs-card-title) / 22px var(--font-sans);
    letter-spacing: 0;
  }
  .seen .title {
    font-weight: 500;
    color: var(--muted);
  }
  .open {
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    overflow: hidden;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .broken .open {
    word-break: break-all;
  }
  .mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--target);
    height: var(--target);
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--unseen);
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .seen .mark {
    color: var(--muted);
  }
  .mark:active:not([aria-disabled='true']) {
    transform: scale(0.92);
  }
  .retry {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 12px;
    border: 0;
    background: none;
    color: var(--ink);
    font-weight: 700;
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
    cursor: pointer;
    touch-action: manipulation;
  }
  .badge {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--overlay);
    color: var(--on-overlay);
    border-radius: var(--radius-mark);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .letter {
    font: 600 34px / 1 var(--font-serif);
    color: var(--muted);
  }

  /* ---- list ---- */
  .list .inner {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 4px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
  }
  .list.seen .inner {
    background: transparent;
  }
  .gutter {
    display: flex;
    flex: none;
    justify-content: center;
    align-self: stretch;
    width: 16px;
    padding-top: 12px;
  }
  .list .thumb {
    position: relative;
    z-index: 1;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 76px;
    height: 76px;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius-chip);
    background: var(--shelf);
    color: var(--muted);
  }
  button.thumb {
    cursor: pointer;
    touch-action: manipulation;
  }
  .thumb.tile {
    border: 1px solid var(--line);
  }
  .thumb.bare {
    border: 1.5px dashed var(--board);
  }
  .list.seen img,
  .list.seen .letter {
    opacity: 0.6;
    filter: saturate(0.55);
  }
  .thumb .ext {
    position: absolute;
    right: 4px;
    bottom: 4px;
    width: 24px;
    height: 24px;
  }
  .body {
    flex: 1;
    min-width: 0;
    padding-right: 42px;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 18px;
    font-size: var(--fs-meta);
    font-weight: 700;
    color: var(--muted);
  }
  .important,
  .badge.star {
    color: var(--important);
  }
  .important {
    display: inline-flex;
  }
  .queue {
    color: var(--ink);
  }
  .list .title {
    margin: 0 0 2px;
    line-height: 20px;
  }
  /* The title button covers the whole card; thumbnail and mark sit above it. */
  .list .open::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .list .open:focus-visible {
    outline: none;
  }
  .list .inner:has(.open:focus-visible) {
    outline: 3px solid var(--unseen);
    outline-offset: 2px;
  }
  .desc {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    margin: 0;
    overflow: hidden;
    font-size: var(--fs-desc);
    line-height: 17px;
    color: var(--muted);
  }
  .list .origin {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-top: 2px;
    font-size: var(--fs-origin);
    line-height: 16px;
    color: var(--muted);
  }
  .origin span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .origin span:last-child:not(:first-child) {
    flex: none;
    white-space: nowrap;
  }
  .list .mark {
    position: absolute;
    top: 4px;
    right: 6px;
    z-index: 1;
  }
  .footer {
    position: relative;
    z-index: 1;
    margin-top: 8px;
  }
  .grid .footer {
    margin: 0 10px 12px;
  }
  .list .retry {
    position: relative;
    z-index: 1;
    margin-left: -12px;
  }

  /* ---- grid ---- */
  .grid {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
  }
  .grid.seen {
    background: transparent;
  }
  .photo {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    aspect-ratio: 1 / 1;
    overflow: hidden;
    background: var(--shelf);
    color: var(--muted);
  }
  .photo.tile .letter {
    font-size: 56px;
  }
  .photo.bare {
    border-bottom: 1.5px dashed var(--board);
  }
  .grid.seen img,
  .grid.seen .letter {
    opacity: 0.6;
    filter: saturate(0.55);
  }
  .original {
    position: absolute;
    inset: 0;
    z-index: 1;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    cursor: pointer;
    touch-action: manipulation;
  }
  .photo .badge {
    position: absolute;
    z-index: 2;
    pointer-events: none;
  }
  .type {
    left: 8px;
    top: 8px;
    gap: 4px;
    padding: 3px 8px 3px 6px;
    font-size: var(--fs-meta);
    font-weight: 700;
    line-height: 18px;
  }
  .badge.star {
    right: 8px;
    top: 8px;
    width: 30px;
    height: 30px;
    color: var(--star-on-overlay);
  }
  .photo .ext {
    left: 8px;
    bottom: 8px;
    width: 24px;
    height: 24px;
  }
  /* The 48 px mark carries a smaller dark plate so it reads over any photo. */
  .grid .mark {
    position: absolute;
    right: 0;
    bottom: 0;
    z-index: 3;
    color: var(--on-overlay);
  }
  .grid .mark::before {
    content: '';
    position: absolute;
    inset: 8px;
    border-radius: 8px;
    background: var(--overlay);
  }
  .grid .mark :global(svg) {
    position: relative;
  }
  .text {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 0 10px;
  }
  .text .dot {
    flex: none;
    margin-top: 20px;
  }
  .grid .title {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-grid-title);
    line-height: 20px;
  }
  .grid .open {
    min-height: var(--target);
    padding: 14px 0 0;
  }
  .grid .origin {
    margin: 0;
    padding: 0 10px 12px 28px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-origin);
    line-height: 17px;
    color: var(--muted);
  }
  .grid .retry {
    align-self: flex-start;
    margin: 0 6px 6px 18px;
  }

  @media (hover: hover) and (pointer: fine) {
    .mark:hover {
      background: var(--shelf);
    }
    .grid .mark:hover {
      background: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark {
      transition: none;
    }
  }
</style>
