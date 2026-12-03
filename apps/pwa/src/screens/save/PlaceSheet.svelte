<script lang="ts">
  import { BottomSheet, Button, DestinationButton, FilterChip, TextField } from '@stash/ui';
  import { useApp } from '../../lib/app.svelte';
  import type { SheetState } from '../../lib/app.svelte';
  import { categoryTree, recentCategories } from '../../lib/views';

  const app = useApp();

  let { sheet, open }: { sheet: SheetState; open: boolean } = $props();

  let newName = $state('');
  let newParent = $state<string | null>(null);

  const item = $derived(app.item(sheet.itemId));
  const tree = $derived(categoryTree(app.categories, app.items));
  const recent = $derived(recentCategories(app.categories, app.recent));
  async function place(categoryId: string | null) {
    const id = item?.id;
    if (id && (await app.place(id, categoryId))) app.closeSheet();
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    const id = item?.id;
    const name = newName.trim();
    if (!id || !name) return;
    let created: string | undefined;
    const done = await app.change(async () => {
      created = (await app.service.createCategory(name, newParent)).id;
    });
    if (done && created) {
      newName = '';
      await place(created);
    }
  }
</script>

{#if item}
  <BottomSheet {open} label="Colocar guardado" title="Colocar en" onclose={() => app.closeSheet()}>
    <p class="name">{item.title}</p>
    <div class="row">
      <FilterChip
        label="Importante"
        leading="star"
        pressed={item.starred}
        onclick={() => void app.setStarred(item.id, !item.starred)}
      />
    </div>

    {#if recent.length > 0}
      <h3>Usadas hace poco</h3>
      <div class="destinations">
        {#each recent as category (category.id)}
          <DestinationButton
            label={category.name}
            hint={category.parentId ? app.categoryName(category.parentId) : undefined}
            onclick={() => place(category.id)}
          />
        {/each}
      </div>
    {/if}

    <h3>Todas las categorías</h3>
    <div class="destinations">
      {#if item.categoryId !== null}
        <DestinationButton label="Bandeja" hint="Sin categoría" other onclick={() => place(null)} />
      {/if}
      {#each tree as node (node.category.id)}
        <DestinationButton label={node.category.name} onclick={() => place(node.category.id)} />
        {#each node.subcategories as sub (sub.category.id)}
          <DestinationButton
            label={sub.category.name}
            hint={node.category.name}
            onclick={() => place(sub.category.id)}
          />
        {/each}
      {/each}
    </div>

    <form onsubmit={create}>
      <TextField label="Nueva categoría" bind:value={newName} />
      <label class="parent">
        Dentro de
        <select bind:value={newParent}>
          <option value={null}>Ninguna (categoría nueva)</option>
          {#each tree as node (node.category.id)}
            <option value={node.category.id}>{node.category.name}</option>
          {/each}
        </select>
      </label>
      <Button type="submit">Crear y colocar</Button>
    </form>
    <Button variant="primary" onclick={() => app.closeSheet()}>Hecho</Button>
  </BottomSheet>
{/if}

<style>
  .name {
    margin: 0 0 4px;
    font-weight: 600;
  }
  .row {
    margin-bottom: 8px;
  }
  h3 {
    margin: 12px 0 8px;
    font-size: var(--fs-help);
  }
  .destinations {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 16px 0;
  }
  .parent {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
</style>
