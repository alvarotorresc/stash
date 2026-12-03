<script lang="ts">
  import { Button, IconButton, ScreenTitle, Shelf } from '@stash/ui';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { savedCount } from '../lib/format';
  import { categoryTree } from '../lib/views';
  import CategoriesEmpty from './categories/CategoriesEmpty.svelte';
  import TabLayout from './TabLayout.svelte';

  const app = useApp();
  const tree = $derived(categoryTree(app.categories, app.items));
  const total = $derived(tree.reduce((sum, node) => sum + node.count, 0));
  const unseen = $derived(tree.reduce((sum, node) => sum + node.unseen, 0));
  const manage = () => app.router.go({ name: 'manage' });

  /** Thumbnails for the cover of a category, from what is in it or in its subcategories. */
  function covers(id: string, subIds: string[]) {
    const ids = new Set([id, ...subIds]);
    return app.items
      .filter((item) => item.categoryId !== null && ids.has(item.categoryId) && item.thumbnail.src)
      .slice(0, 4)
      .map((item) => item.thumbnail.src as string);
  }
</script>

<TabLayout active="categories">
  <div class="top">
    <ScreenTitle
      title="Categorías"
      subtitle={tree.length === 0
        ? undefined
        : `${savedCount(total)} en ${tree.length} ${tree.length === 1 ? 'categoría' : 'categorías'} · ${unseen} sin ver`}
    />
    {#if tree.length > 0}
      <div class="edit"><IconButton icon="pencil" label="Editar" onclick={manage} /></div>
    {/if}
  </div>
  <LoadGate>
    {#if tree.length === 0}
      <CategoriesEmpty
        title="Todavía no hay categorías"
        text="Crea una para empezar a ordenar. Lo que guardes antes irá a la Bandeja."
      >
        <Button variant="primary" icon="add" onclick={manage}>Crear categoría</Button>
      </CategoriesEmpty>
    {:else}
      <div class="shelves">
        {#each tree as node (node.category.id)}
          <Shelf
            name={node.category.name}
            count={node.count}
            unseen={node.unseen}
            covers={covers(
              node.category.id,
              node.subcategories.map((sub) => sub.category.id),
            )}
            subcategories={node.subcategories.map((sub) => ({
              id: sub.category.id,
              name: sub.category.name,
              count: sub.count,
              unseen: sub.unseen,
            }))}
            onopen={() => app.router.go({ name: 'category', id: node.category.id })}
            onopensub={(subId) => app.router.go({ name: 'category', id: node.category.id, subId })}
            onopenunseen={(subId) =>
              app.router.go({ name: 'category', id: node.category.id, subId, unseen: true })}
          />
        {/each}
      </div>
    {/if}
  </LoadGate>
</TabLayout>

<style>
  .top {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    justify-content: space-between;
    padding-right: 12px;
  }
  .edit {
    flex: none;
    padding-top: 8px;
  }
  .shelves {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 0 12px;
    animation: fade-in var(--dur-fast) var(--ease-out);
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
</style>
