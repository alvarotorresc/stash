<script lang="ts">
  import { Icon, type IconName } from '@stash/ui';
  import type { Item } from '../../lib/service';

  let { item }: { item: Item } = $props();

  const unreadable = $derived(item.status === 'unreadable');
  const icon = $derived<IconName>(unreadable ? 'unlink' : item.type);
  const label = $derived(unreadable ? 'Enlace' : item.typeLabel);
  const initial = $derived(item.title.charAt(0).toUpperCase());
</script>

<div class="hero" style:--tone="var(--t{item.thumbnail.tone})">
  {#if item.thumbnail.src && !unreadable}
    <img src={item.thumbnail.src} alt="" />
  {:else if unreadable}
    <span class="tile" aria-hidden="true"><Icon name="unlink" size={40} /></span>
  {:else}
    <span class="tile letter" aria-hidden="true">{initial}</span>
  {/if}
  <span class="badge"><Icon name={icon} size={18} />{label}</span>
</div>

<style>
  .hero {
    position: relative;
    flex: none;
    height: 136px;
    margin: 4px 16px 0;
    overflow: hidden;
    border-radius: var(--radius-block);
    background: var(--tone);
    animation: enter var(--dur-vt) var(--ease-out);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .tile {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--ink);
    opacity: 0.75;
  }
  .letter {
    font-family: var(--font-serif);
    font-size: 72px;
    font-weight: 600;
  }
  .badge {
    position: absolute;
    left: 12px;
    bottom: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px 4px 8px;
    border-radius: var(--radius-chip);
    background: var(--overlay);
    color: var(--on-overlay);
    font-size: var(--fs-desc);
    font-weight: 700;
  }
  @keyframes enter {
    from {
      opacity: 0;
      transform: scale(0.98);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .hero {
      animation-name: fade;
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
  }
</style>
