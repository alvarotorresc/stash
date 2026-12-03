<script lang="ts">
  import { Icon } from '@stash/ui';
  import type { IconName } from '@stash/ui';
  import { SOURCE_LABELS, openOriginal, timeAgo } from '../../lib/format';
  import type { Item } from '../../lib/service';

  interface Props {
    item: Item;
    message?: string;
  }

  let { item, message }: Props = $props();

  const KIND_ICONS: Record<string, IconName> = {
    reel: 'reel',
    video: 'video',
    post: 'post',
    article: 'article',
  };
  const ready = $derived(item.status === 'ready');
  const label = $derived(
    item.status === 'queued' ? 'En cola' : item.status === 'unreadable' ? 'Enlace' : item.typeLabel,
  );
  const icon = $derived<IconName>(
    item.status === 'queued' ? 'cloud_off' : (KIND_ICONS[item.type] ?? 'unlink'),
  );
  const source = $derived(
    item.origin ? `${SOURCE_LABELS[item.source]}, ${item.origin}` : SOURCE_LABELS[item.source],
  );
  const text = $derived(item.description || message);
</script>

<article class="one">
  <div
    class="photo"
    class:bare={!ready && !item.thumbnail.src}
    style:background={item.thumbnail.src || !ready ? undefined : `var(--t${item.thumbnail.tone})`}
  >
    {#if item.thumbnail.src}
      <img src={item.thumbnail.src} alt="" />
    {:else if ready}
      <span class="letter" aria-hidden="true">{item.title.charAt(0).toUpperCase()}</span>
    {:else}
      <Icon name="cloud_off" size={32} />
    {/if}
    <span class="badge"><Icon name={icon} size={18} />{label}</span>
    {#if ready}
      <button
        type="button"
        class="ext"
        aria-label="Abrir el original: {item.title}"
        onclick={() => openOriginal(item.url)}
      >
        <Icon name="external" size={20} />
      </button>
    {/if}
  </div>
  <div class="text">
    <h2 class:raw={!ready}>{item.title}</h2>
    {#if text}<p class="desc">{text}</p>{/if}
    <p class="origin"><span>{source}</span><span>{timeAgo(item.savedAt, Date.now())}</span></p>
  </div>
</article>

<style>
  .one {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--surface);
  }
  .photo {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    aspect-ratio: 2.15 / 1;
    overflow: hidden;
    background: var(--shelf);
    color: var(--muted);
  }
  .photo.bare {
    border-bottom: 1.5px dashed var(--board);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .letter {
    color: var(--ink);
    font: 600 64px / 1 var(--font-serif);
    opacity: 0.6;
  }
  .badge {
    position: absolute;
    top: 8px;
    left: 8px;
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 3px 8px 3px 6px;
    border-radius: var(--radius-mark);
    background: var(--overlay);
    color: var(--on-overlay);
    font-size: var(--fs-meta);
    font-weight: 700;
    line-height: 18px;
  }
  .ext {
    position: absolute;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--target);
    height: var(--target);
    padding: 0;
    border: 0;
    background: none;
    color: var(--on-overlay);
    cursor: pointer;
    touch-action: manipulation;
  }
  .ext::before {
    content: '';
    position: absolute;
    inset: 6px;
    border-radius: var(--radius-control);
    background: var(--overlay);
  }
  .ext :global(svg) {
    position: relative;
  }
  .text {
    padding: 12px 14px 14px;
  }
  h2 {
    margin: 0 0 4px;
    font: 600 24px / 1.2 var(--font-serif);
    overflow-wrap: anywhere;
  }
  h2.raw {
    font: 700 var(--fs-card-title) / 22px var(--font-sans);
    word-break: break-all;
  }
  .desc {
    margin: 0 0 8px;
    color: var(--muted);
    font-size: var(--fs-desc);
    line-height: 20px;
  }
  .origin {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-origin);
  }
  .origin span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
