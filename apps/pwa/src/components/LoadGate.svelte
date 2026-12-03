<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Button, InlineNotice } from '@stash/ui';
  import Opening from './Opening.svelte';
  import { useApp } from '../lib/app.svelte';

  /** Shows the loading and failure states of the first load; the screen only draws what is ready. */
  let { children }: { children: Snippet } = $props();
  const app = useApp();
</script>

{#if app.loadFailed}
  <div class="notice">
    <InlineNotice icon="cloud_off" title="No se han podido cargar tus guardados">
      Lo guardado no se ha perdido. Vuelve a intentarlo en un momento.
    </InlineNotice>
    <Button onclick={() => app.refresh()}>Reintentar</Button>
  </div>
{:else if app.loading && app.items.length === 0}
  <Opening />
{:else}
  {@render children()}
{/if}

<style>
  .notice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    margin: 0 12px 12px;
  }
  .notice > :global(*:first-child) {
    align-self: stretch;
  }
</style>
