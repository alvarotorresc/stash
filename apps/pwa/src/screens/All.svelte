<script lang="ts">
  import { EmptyState, ScreenTitle, SearchField } from '@stash/ui';
  import FilterBar, { type FilterState } from '../components/FilterBar.svelte';
  import ItemCard from '../components/ItemCard.svelte';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { filterItems } from '../lib/views';
  import TabLayout from './TabLayout.svelte';

  const app = useApp();
  let query = $state('');
  let filter = $state<FilterState>({ read: 'all', starred: false, type: 'all' });

  const items = $derived(filterItems(app.items, app.categories, { query, ...filter }));
  const unseen = $derived(app.items.filter((item) => !item.read).length);
</script>

<TabLayout active="all">
  <ScreenTitle
    title="Todo"
    subtitle={app.loading ? 'Cargando…' : `${app.items.length} guardados · ${unseen} sin ver`}
  />
  <div class="search">
    <SearchField label="Buscar en todo" placeholder="Buscar" bind:value={query} />
  </div>
  <LoadGate>
    <FilterBar bind:filter />
    {#if items.length === 0}
      <EmptyState
        title={app.items.length === 0 ? 'Aún no has guardado nada' : 'Nada con estos filtros'}
        text={app.items.length === 0
          ? 'Comparte un enlace a Stash desde cualquier app del móvil.'
          : 'Prueba a quitar alguno.'}
      />
    {:else}
      <ul class="cards" aria-label="Guardados">
        {#each items as item (item.id)}
          <li><ItemCard {item} /></li>
        {/each}
      </ul>
    {/if}
  </LoadGate>
</TabLayout>

<style>
  .search {
    padding: 0 12px 8px;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0 0;
    padding: 0 12px;
    list-style: none;
  }
</style>
