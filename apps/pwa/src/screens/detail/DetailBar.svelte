<script lang="ts">
  import { IconButton } from '@stash/ui';

  interface Props {
    title: string;
    onback: () => void;
    /** Without it the bar has no menu (while loading, or when the item is gone). */
    ondelete?: () => void;
    /** Changes need the network. */
    online?: boolean;
  }

  let { title, onback, ondelete, online = true }: Props = $props();

  let open = $state(false);
  let menu = $state<HTMLElement>();

  function close() {
    open = false;
  }

  function onwindowclick(event: MouseEvent) {
    if (open && menu && !menu.contains(event.target as Node)) close();
  }

  function onkeydown(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  }
</script>

<svelte:window onclick={onwindowclick} />

<header class="bar">
  <IconButton icon="arrow_back" label="Volver" onclick={onback} />
  <h1>{title}</h1>
  {#if ondelete}
    <div class="menu" bind:this={menu} {onkeydown} role="presentation">
      <IconButton
        icon="more"
        label="Más acciones"
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={() => (open = !open)}
      />
      {#if open}
        <div class="pop" role="menu" aria-label="Más acciones">
          <button
            type="button"
            role="menuitem"
            class="item"
            disabled={!online}
            onclick={() => {
              close();
              ondelete();
            }}
          >
            Borrar
          </button>
          {#if !online}<p class="why">Sin conexión: borrar necesita red.</p>{/if}
        </div>
      {/if}
    </div>
  {/if}
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 52px;
    padding: env(safe-area-inset-top, 0px) 6px 0;
  }
  h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding-left: 2px;
    overflow: hidden;
    font-size: 20px;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .menu {
    position: relative;
  }
  .pop {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 10;
    min-width: 180px;
    padding: 4px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    background: var(--surface);
    animation: appear var(--dur-fast) var(--ease-out);
  }
  .item {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: var(--target);
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-chip);
    background: transparent;
    color: var(--danger);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
  }
  .item:disabled {
    color: var(--muted);
    cursor: not-allowed;
  }
  .why {
    margin: 0;
    padding: 0 12px 8px;
    color: var(--muted);
    font-size: var(--fs-meta);
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
