<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Accessible name of the group, for example "Filtros". */
    label: string;
    /** scroll: one row that scrolls sideways. wrap: chips flow onto more rows. */
    layout?: 'scroll' | 'wrap';
    /** Stick to the top of the scrolling container: the filter row. */
    sticky?: boolean;
    children: Snippet;
  }

  let { label, layout = 'scroll', sticky = false, children }: Props = $props();
</script>

<div class="row {layout}" class:sticky role="group" aria-label={label}>
  {@render children()}
</div>

<style>
  .row {
    display: flex;
    gap: var(--gap-chip);
  }
  .scroll {
    padding: 8px 16px 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .scroll::-webkit-scrollbar {
    display: none;
  }
  .wrap {
    flex-wrap: wrap;
  }
  .sticky {
    position: sticky;
    top: 0;
    z-index: 3;
    background: var(--bg);
  }
</style>
