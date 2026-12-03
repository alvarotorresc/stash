<script lang="ts">
  import { Button, Dialog, FilterChip, IconButton, SubpageBar, TextField } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';
  import { savedCount } from '../lib/format';
  import type { Category } from '../lib/service';
  import { categoryTree } from '../lib/views';

  const app = useApp();
  const tree = $derived(categoryTree(app.categories, app.items));

  let rootName = $state('');
  /** New subcategory names, by the id of the category they go under. */
  let subNames = $state<Record<string, string>>({});
  let confirming = $state<{ category: Category; count: number; subs: number } | null>(null);

  async function create(name: string, parentId: string | null) {
    const trimmed = name.trim();
    return trimmed ? app.change(() => app.service.createCategory(trimmed, parentId)) : false;
  }

  async function addRoot(event: SubmitEvent) {
    event.preventDefault();
    if (await create(rootName, null)) rootName = '';
  }

  async function addSub(event: SubmitEvent, parentId: string) {
    event.preventDefault();
    if (await create(subNames[parentId] ?? '', parentId)) subNames[parentId] = '';
  }

  async function rename(category: Category, event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const name = input.value.trim();
    if (name === category.name) return;
    if (!name || !(await app.change(() => app.service.renameCategory(category.id, name)))) {
      input.value = category.name;
    }
  }

  /** Moves one place up or down among the siblings of its level. */
  function move(siblings: Category[], id: string, by: -1 | 1) {
    const ids = siblings.map((entry) => entry.id);
    const at = ids.indexOf(id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= ids.length) return;
    [ids[at], ids[to]] = [ids[to] as string, ids[at] as string];
    void app.change(() => app.service.reorderCategories(ids));
  }

  async function confirmDelete() {
    const target = confirming;
    confirming = null;
    if (target) await app.change(() => app.service.deleteCategory(target.category.id));
  }
</script>

{#snippet row(category: Category, siblings: Category[], count: number)}
  <div class="row">
    <input
      class="name"
      aria-label="Nombre de {category.name}"
      value={category.name}
      onchange={(event) => rename(category, event)}
    />
    <span class="count">{savedCount(count)}</span>
    <IconButton
      icon="up"
      label="Subir {category.name}"
      onclick={() => move(siblings, category.id, -1)}
    />
    <IconButton
      icon="down"
      label="Bajar {category.name}"
      onclick={() => move(siblings, category.id, 1)}
    />
    <IconButton
      icon="trash"
      label="Borrar {category.name}"
      onclick={() => {
        const node = tree.find((entry) => entry.category.id === category.id);
        confirming = { category, count, subs: node?.subcategories.length ?? 0 };
      }}
    />
  </div>
{/snippet}

<SubpageBar title="Gestionar categorías" onback={() => app.router.back({ name: 'categories' })} />
<main class="content">
  <form onsubmit={addRoot}>
    <TextField label="Nueva categoría" bind:value={rootName} />
    <Button type="submit">Añadir</Button>
  </form>

  {#each tree as node (node.category.id)}
    <section class="block" aria-label={node.category.name}>
      {@render row(
        node.category,
        tree.map((entry) => entry.category),
        node.count,
      )}
      <div class="view">
        <span>Ver como</span>
        <FilterChip
          label="Lista"
          pressed={node.category.view === 'list'}
          onclick={() =>
            void app.change(() => app.service.setCategoryView(node.category.id, 'list'))}
        />
        <FilterChip
          label="Fotos"
          pressed={node.category.view === 'photos'}
          onclick={() =>
            void app.change(() => app.service.setCategoryView(node.category.id, 'photos'))}
        />
      </div>
      <div class="subs">
        {#each node.subcategories as sub (sub.category.id)}
          {@render row(
            sub.category,
            node.subcategories.map((entry) => entry.category),
            sub.count,
          )}
        {/each}
      </div>
      <form onsubmit={(event) => addSub(event, node.category.id)}>
        <TextField
          label="Añadir subcategoría en {node.category.name}"
          value={subNames[node.category.id] ?? ''}
          oninput={(event) => (subNames[node.category.id] = event.currentTarget.value)}
        />
        <Button type="submit">Añadir</Button>
      </form>
    </section>
  {/each}
</main>

<Dialog
  open={confirming !== null}
  title="¿Borrar {confirming?.category.name ?? ''}?"
  onclose={() => (confirming = null)}
>
  {#if confirming}
    <p>
      {#if confirming.subs > 0}
        Se borran también sus {confirming.subs}
        {confirming.subs === 1 ? 'subcategoría' : 'subcategorías'}.
      {/if}
      {confirming.count === 0
        ? 'No tiene guardados. No se pierde nada.'
        : `Sus ${savedCount(confirming.count)} vuelven a la Bandeja. No se pierde nada.`}
    </p>
    <Button variant="danger-solid" onclick={confirmDelete}>Borrar</Button>
    <Button onclick={() => (confirming = null)}>Cancelar</Button>
  {/if}
</Dialog>

<style>
  .content {
    display: flex;
    flex-direction: column;
    gap: 12px;
    flex: 1;
    min-height: 0;
    padding: 12px 12px 24px;
    overflow-y: auto;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-block);
  }
  .row {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .name {
    flex: 1;
    min-width: 0;
    font: inherit;
  }
  .count {
    font-size: var(--fs-help);
  }
  .view {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .subs {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-left: 16px;
  }
</style>
