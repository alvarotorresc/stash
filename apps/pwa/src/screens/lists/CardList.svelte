<script lang="ts">
  import { untrack } from 'svelte';
  import { DURATION, EASE, prefersReducedMotion } from '@stash/ui';
  import type { Item } from '../../lib/service';
  import ListCard from './ListCard.svelte';

  interface Props {
    items: readonly Item[];
    photos?: boolean;
    highlight?: string;
    /** Changes whenever the filters do: the whole list fades back in. */
    fadeKey: string;
  }

  let { items, photos = false, highlight = '', fadeKey }: Props = $props();

  let list = $state<HTMLUListElement>();
  let first = true;

  $effect(() => {
    void fadeKey;
    const node = list;
    untrack(() => {
      if (first) {
        first = false;
        return;
      }
      // No card moves: the list goes from 0.6 to 1 so the change is not a hard cut.
      if (!node || prefersReducedMotion() || typeof node.animate !== 'function') return;
      node.animate([{ opacity: 0.6 }, { opacity: 1 }], {
        duration: DURATION.fast,
        easing: EASE.out,
      });
    });
  });
</script>

<ul bind:this={list} class="cards" class:photos aria-label="Guardados">
  {#each items as item (item.id)}
    <ListCard {item} variant={photos ? 'grid' : 'list'} {highlight} />
  {/each}
</ul>

<style>
  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--gap-list);
    margin: 4px 0 0;
    padding: 0 16px 0;
    list-style: none;
  }
  .cards.photos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 12px;
  }
  /* Cards far from the screen are not laid out: 76 saved items scroll smoothly. */
  .cards > :global(li) {
    content-visibility: auto;
    contain-intrinsic-size: auto 112px;
  }
  .photos > :global(li) {
    contain-intrinsic-size: auto 270px;
  }
</style>
