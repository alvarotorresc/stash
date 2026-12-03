<script lang="ts">
  import { ChipRow, EmptyState, FilterChip, SubpageBar } from '@stash/ui';
  import FilterBar, { type FilterState } from '../components/FilterBar.svelte';
  import ItemCard from '../components/ItemCard.svelte';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { savedCount } from '../lib/format';
  import { categoryTree, filterItems } from '../lib/views';

  interface Props {
    id: string;
    /** Opens with this subcategory chosen. */
    subId?: string;
    /** Opens with only the unseen. */
    unseen?: boolean;
  }

  let { id, subId, unseen = false }: Props = $props();
  const app = useApp();

  // The route only sets where the screen opens: the chips are local from then on.
  // svelte-ignore state_referenced_locally
  let sub = $state<string | undefined>(subId);
  // svelte-ignore state_referenced_locally
  let filter = $state<FilterState>({
    read: unseen ? 'unread' : 'all',
    starred: false,
    type: 'all',
  });

  const node = $derived(categoryTree(app.categories, app.items).find((n) => n.category.id === id));
  const items = $derived(
    filterItems(app.items, app.categories, { categoryId: id, subcategoryId: sub, ...filter }),
  );
  const photos = $derived(node?.category.view === 'photos');
</script>

<SubpageBar
  title={node?.category.name ?? 'Categoría'}
  onback={() => app.router.back({ name: 'categories' })}
/>
<main class="content">
  <LoadGate>
    {#if !node}
      <EmptyState
        title="Esta categoría ya no existe"
        text="Vuelve a Categorías para ver las que hay."
      />
    {:else}
      <p class="summary">{savedCount(node.count)} · {node.unseen} sin ver</p>
      {#if node.subcategories.length > 0}
        <ChipRow label="Subcategorías">
          <FilterChip
            label="Todas"
            count={node.count}
            pressed={!sub}
            onclick={() => (sub = undefined)}
          />
          {#each node.subcategories as entry (entry.category.id)}
            <FilterChip
              label={entry.category.name}
              count={entry.count}
              pressed={sub === entry.category.id}
              onclick={() => (sub = entry.category.id)}
            />
          {/each}
        </ChipRow>
      {/if}
      <FilterBar bind:filter />
      {#if items.length === 0}
        <EmptyState title="Nada con estos filtros" text="Prueba a quitar alguno." />
      {:else}
        <ul class="cards" class:photos aria-label="Guardados">
          {#each items as item (item.id)}
            <li><ItemCard {item} variant={photos ? 'grid' : 'list'} /></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </LoadGate>
</main>

<style>
  .content {
    flex: 1;
    min-height: 0;
    padding-bottom: 24px;
    overflow-y: auto;
  }
  .summary {
    margin: 0 12px 8px;
    color: var(--ink-2, inherit);
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0 0;
    padding: 0 12px;
    list-style: none;
  }
  .cards.photos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 12px;
  }
</style>
