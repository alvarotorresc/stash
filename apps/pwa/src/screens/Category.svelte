<script lang="ts">
  import {
    BottomBar,
    ChipRow,
    EmptyState,
    FilterChip,
    IconButton,
    SHELF_TABS,
    type ShelfTab,
  } from '@stash/ui';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { savedCount } from '../lib/format';
  import { categoryTree, filterItems } from '../lib/views';
  import CardList from './lists/CardList.svelte';
  import FilterRow from './lists/FilterRow.svelte';
  import ListEmpty from './lists/ListEmpty.svelte';
  import Summary from './lists/Summary.svelte';
  import { KeepSeen } from './lists/KeepSeen.svelte';
  import {
    NO_FILTER,
    activeFilters,
    applyUnseen,
    baseItems,
    filtersPhrase,
    placedCount,
    signature,
  } from './lists/filters';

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
  let filter = $state({ ...NO_FILTER, unseen });

  const node = $derived(categoryTree(app.categories, app.items).find((n) => n.category.id === id));
  const subNode = $derived(node?.subcategories.find((entry) => entry.category.id === sub));
  const scope = $derived(
    filterItems(app.items, app.categories, { categoryId: id, subcategoryId: sub }),
  );
  const base = $derived(
    baseItems(app.items, app.categories, filter, '', { categoryId: id, subcategoryId: sub }),
  );

  const keep = new KeepSeen();
  const key = $derived(`${sub ?? ''}|${signature(filter)}`);
  $effect.pre(() => {
    keep.update(key, filter.unseen, base);
  });

  const items = $derived(applyUnseen(base, filter.unseen, keep.kept));
  const photos = $derived(node?.category.view === 'photos');
  const filters = $derived(activeFilters(filter));
  const scopeName = $derived(subNode?.category.name ?? node?.category.name ?? '');
  const scopeUnseen = $derived(scope.filter((item) => !item.read).length);
  const baseUnseen = $derived(base.filter((item) => !item.read).length);

  const summary = $derived(
    items.length === scope.length
      ? savedCount(scope.length)
      : `${items.length} de ${scope.length} guardados`,
  );
  const unseenShown = $derived.by(() => {
    if (filters === 0) return scopeUnseen;
    if (items.length === 0) return scopeUnseen === 0 && scope.length > 0 ? 0 : null;
    return items.filter((item) => !item.read).length;
  });

  const routes: Record<ShelfTab, { name: ShelfTab }> = {
    inbox: { name: 'inbox' },
    categories: { name: 'categories' },
    all: { name: 'all' },
  };
  const tabs = $derived(
    SHELF_TABS.map((tab) => (tab.id === 'inbox' ? { ...tab, count: app.inboxCount } : { ...tab })),
  );

  function clearFilters() {
    filter = { ...NO_FILTER };
  }
</script>

<header class="bar">
  <IconButton
    icon="arrow_back"
    label="Volver"
    onclick={() => app.router.back({ name: 'categories' })}
  />
  <h1>{node?.category.name ?? 'Categoría'}</h1>
  {#if node}
    <IconButton
      icon="pencil"
      label="Editar categoría"
      onclick={() => app.router.go({ name: 'manage' })}
    />
  {/if}
</header>
<main class="content">
  <LoadGate>
    {#if !node}
      <EmptyState
        title="Esta categoría ya no existe"
        text="Vuelve a Categorías para ver las que hay."
      />
    {:else}
      <Summary text={summary} unseen={unseenShown} />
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
      <FilterRow bind:filter unseenCount={baseUnseen} />
      {#if scope.length === 0 && subNode}
        <ListEmpty
          art="subcategory"
          title="{subNode.category.name} no tiene guardados"
          text="Cambia la subcategoría de un guardado desde su ficha."
          action={{
            label: `Ver los ${node.count} de ${node.category.name}`,
            onclick: () => (sub = undefined),
          }}
        />
      {:else if scope.length === 0}
        <ListEmpty
          art="category"
          title="{node.category.name} está vacía"
          text={app.inboxCount > 0
            ? `Coloca aquí lo que tengas en la Bandeja. Ahora mismo ${placedCount(app.inboxCount)}.`
            : 'Comparte algo desde otra app y colócalo aquí.'}
          action={app.inboxCount > 0
            ? { label: 'Abrir la Bandeja', onclick: () => app.router.replace(routes.inbox) }
            : undefined}
        />
      {:else if items.length === 0 && filters === 1 && filter.unseen}
        <ListEmpty
          art="seen"
          title="Todo visto"
          text="No te queda nada sin ver en {scopeName}."
          action={{ label: `Ver los ${scope.length} guardados`, onclick: clearFilters }}
        />
      {:else if items.length === 0}
        <ListEmpty
          art="filters"
          title="Nada con estos filtros"
          text="Ningún guardado de {scopeName} cumple {filtersPhrase(filters)}."
          action={{ label: 'Quitar filtros', onclick: clearFilters }}
        />
      {:else}
        <CardList {items} {photos} fadeKey={key} />
      {/if}
    {/if}
  </LoadGate>
</main>
<BottomBar active="categories" {tabs} onnavigate={(tab) => app.router.replace(routes[tab])} />

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 56px;
    padding: env(safe-area-inset-top, 0px) 6px 0;
  }
  h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font: 600 var(--fs-screen-title) / 1.15 var(--font-serif);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .content {
    flex: 1;
    min-height: 0;
    padding-bottom: 24px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
</style>
