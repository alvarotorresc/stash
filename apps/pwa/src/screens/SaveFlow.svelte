<script lang="ts">
  import { useApp } from '../lib/app.svelte';
  import type { SheetState } from '../lib/app.svelte';
  import PlaceSheet from './shared/PlaceSheet.svelte';
  import ShareSheet from './save/ShareSheet.svelte';

  const app = useApp();

  // Keeps the last sheet while it slides out. Each opening is a new object, so the
  // sheet starts from scratch every time.
  let last = $state<SheetState | null>(null);
  $effect(() => {
    if (app.sheet) last = app.sheet;
  });
</script>

{#if last && last.variant !== 'place'}
  {#key last}
    <ShareSheet sheet={last} open={app.sheet !== null} />
  {/key}
{/if}

<PlaceSheet
  itemId={app.sheet?.variant === 'place' ? app.sheet.itemId : null}
  onclose={() => app.closeSheet()}
  onplaced={() => app.closeSheet()}
  allowInbox
/>
