<script lang="ts">
  import { EmptyState, ScreenTitle } from '@stash/ui';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { categoryTree } from '../lib/views';
  import CardList from './lists/CardList.svelte';
  import FilterRow, { type CategoryOption } from './lists/FilterRow.svelte';
  import ListEmpty from './lists/ListEmpty.svelte';
  import SearchBox from './lists/SearchBox.svelte';
  import Summary from './lists/Summary.svelte';
  import { KeepSeen } from './lists/KeepSeen.svelte';
  import {
    NO_FILTER,
    activeFilters,
    applyUnseen,
    baseItems,
    filtersPhrase,
    signature,
  } from './lists/filters';
  import TabLayout from './TabLayout.svelte';

  const app = useApp();
  let query = $state('');
  let filter = $state({ ...NO_FILTER });

  const base = $derived(baseItems(app.items, app.categories, filter, query));
  const keep = new KeepSeen();
  const key = $derived(signature(filter));
  $effect.pre(() => {
    keep.update(`${key}|${query}`, filter.unseen, base);
  });

  const items = $derived(applyUnseen(base, filter.unseen, keep.kept));
  const filters = $derived(activeFilters(filter, { category: true }));
  const searching = $derived(query.trim() !== '');
  const total = $derived(app.items.length);
  const allUnseen = $derived(app.items.filter((item) => !item.read).length);
  const baseUnseen = $derived(base.filter((item) => !item.read).length);

  const categoryOptions = $derived<CategoryOption[]>(
    categoryTree(app.categories, app.items).flatMap((node) => [
      { value: node.category.id, label: node.category.name, categoryId: node.category.id },
      ...node.subcategories.map((entry) => ({
        value: `${node.category.id}/${entry.category.id}`,
        label: `${node.category.name} › ${entry.category.name}`,
        categoryId: node.category.id,
        subcategoryId: entry.category.id,
      })),
    ]),
  );

  const summary = $derived(
    searching || filters > 0
      ? `${items.length} ${items.length === 1 ? 'resultado' : 'resultados'} de ${total}`
      : `${total} guardados`,
  );
  const unseenShown = $derived(
    searching || filters > 0
      ? items.length === 0
        ? null
        : items.filter((item) => !item.read).length
      : allUnseen,
  );

  function clearFilters() {
    filter = { ...NO_FILTER };
  }
</script>

<TabLayout active="all">
  <ScreenTitle title="Todo" />
  <SearchBox bind:value={query} />
  <LoadGate>
    {#if total === 0}
      <EmptyState
        title="Aún no has guardado nada"
        text="Comparte un enlace a Stash desde cualquier app del móvil."
      />
    {:else}
      <Summary text={summary} unseen={unseenShown} />
      <FilterRow bind:filter unseenCount={baseUnseen} categories={categoryOptions} />
      {#if items.length > 0}
        <CardList {items} highlight={query} fadeKey={key} />
      {:else if filters === 1 && filter.unseen && !searching && allUnseen === 0}
        <ListEmpty
          art="seen"
          title="Todo visto"
          text="No te queda nada sin ver."
          action={{ label: `Ver los ${total} guardados`, onclick: clearFilters }}
        />
      {:else if filters > 0}
        <ListEmpty
          art="filters"
          title="Nada con estos filtros"
          text="Ningún guardado cumple {filtersPhrase(filters)}."
          action={{ label: 'Quitar filtros', onclick: clearFilters }}
        />
      {:else}
        <ListEmpty
          art="search"
          title="Nada para «{query.trim()}»"
          text="Se busca en el título, el texto y la nota. Prueba con otra palabra."
          action={{ label: 'Borrar búsqueda', onclick: () => (query = '') }}
        />
      {/if}
    {/if}
  </LoadGate>
</TabLayout>
