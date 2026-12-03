<script lang="ts">
  import { BottomSheet, Button, Icon, TextField } from '@stash/ui';
  import { useApp } from '../../lib/app.svelte';
  import { savedCount } from '../../lib/format';
  import { categoryTree, recentCategories } from '../../lib/views';

  interface Props {
    /** The item to place; null keeps the sheet closed. */
    itemId: string | null;
    onclose: () => void;
    /** Called once the item has been placed. */
    onplaced: () => void;
    /** Offers "Bandeja" to take an item out of its category. */
    allowInbox?: boolean;
  }

  let { itemId, onclose, onplaced, allowInbox = false }: Props = $props();
  const app = useApp();

  // Keeps the last item while the sheet slides out.
  let lastId = $state<string | null>(null);
  let adding = $state<string | null>(null);
  let name = $state('');
  $effect(() => {
    if (itemId) lastId = itemId;
    else {
      adding = null;
      name = '';
    }
  });

  const item = $derived(lastId ? app.item(lastId) : undefined);
  const tree = $derived(categoryTree(app.categories, app.items));
  const recent = $derived(recentCategories(app.categories, app.recent));
  const pathOf = (id: string) => app.categoryPath(id)?.replace(' › ', ', ') ?? '';

  async function place(categoryId: string) {
    if (!item) return;
    if (await app.placeUndoable(item.id, categoryId)) onplaced();
  }

  async function toInbox() {
    if (item && (await app.place(item.id, null))) onplaced();
  }

  async function create(event: SubmitEvent, parentId: string | null) {
    event.preventDefault();
    const label = name.trim();
    if (!label) return;
    let created: string | undefined;
    const done = await app.change(async () => {
      created = (await app.service.createCategory(label, parentId)).id;
    });
    if (done && created) await place(created);
  }
</script>

<BottomSheet open={itemId !== null && !!item} label="Colocar guardado" title="Colocar en" {onclose}>
  {#if item}
    <p class="name">{item.title}</p>

    {#if tree.length === 0}
      <div class="first">
        <h3>Todavía no hay categorías</h3>
        <p>Crea una para empezar a ordenar. Lo que guardes antes irá a la Bandeja.</p>
        <form onsubmit={(event) => create(event, null)}>
          <TextField label="Nombre de la categoría" bind:value={name} />
          <Button type="submit" variant="primary">Crear y colocar</Button>
        </form>
      </div>
    {:else}
      {#if recent.length > 0}
        <h3>Usadas hace poco</h3>
        <div class="recent">
          {#each recent as category (category.id)}
            <button type="button" class="pill" onclick={() => place(category.id)}>
              {pathOf(category.id)}
            </button>
          {/each}
        </div>
      {/if}

      <h3>Todas las categorías</h3>
      {#if allowInbox && item.categoryId !== null}
        <button type="button" class="inbox" onclick={toInbox}>
          <span class="title">Bandeja</span>
          <span class="count">Sin categoría</span>
        </button>
      {/if}
      <div class="shelves">
        {#each tree as node (node.category.id)}
          <section class="shelf" aria-label={node.category.name}>
            <button type="button" class="head" onclick={() => place(node.category.id)}>
              <span class="title">{node.category.name}</span>
              <span class="count">{savedCount(node.count)}</span>
            </button>
            <div class="subs">
              {#each node.subcategories as sub (sub.category.id)}
                <button type="button" class="chip" onclick={() => place(sub.category.id)}>
                  {sub.category.name}<span class="n">{sub.count}</span>
                </button>
              {/each}
              <button
                type="button"
                class="chip new"
                aria-expanded={adding === node.category.id}
                onclick={() => {
                  adding = adding === node.category.id ? null : node.category.id;
                  name = '';
                }}
              >
                <Icon name="plus" size={18} />Nueva
              </button>
            </div>
            {#if adding === node.category.id}
              <form onsubmit={(event) => create(event, node.category.id)}>
                <TextField label="Nueva subcategoría en {node.category.name}" bind:value={name} />
                <Button type="submit" variant="primary">Crear y colocar</Button>
              </form>
            {/if}
          </section>
        {/each}
      </div>
    {/if}
  {/if}
</BottomSheet>

<style>
  .name {
    display: -webkit-box;
    margin: 0 0 8px;
    overflow: hidden;
    font-weight: 700;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  h3 {
    margin: 16px 0 8px;
    color: var(--muted);
    font: 700 var(--fs-help) var(--font-sans);
    letter-spacing: 0;
  }
  .recent,
  .subs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-chip);
  }
  .pill,
  .chip {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    min-height: var(--target);
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius-chip);
    background: var(--shelf);
    color: var(--ink);
    font: 700 var(--fs-chip) var(--font-sans);
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .pill:active,
  .chip:active,
  .head:active,
  .inbox:active {
    transform: scale(var(--press-scale));
  }
  .n {
    color: var(--muted);
    font-weight: 400;
  }
  .new {
    border: 1.5px dashed var(--board);
    background: transparent;
  }
  .shelves {
    display: flex;
    flex-direction: column;
    gap: var(--gap-block);
  }
  .shelf {
    padding: 4px 12px 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-block);
    background: var(--bg);
  }
  .inbox {
    display: flex;
    gap: 8px;
    align-items: baseline;
    justify-content: space-between;
    width: 100%;
    min-height: var(--target);
    margin-bottom: var(--gap-block);
    padding: 0 12px;
    border: 1.5px dashed var(--board);
    border-radius: var(--radius-block);
    background: transparent;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    justify-content: space-between;
    width: 100%;
    min-height: var(--target);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .title {
    font: 600 var(--fs-shelf) var(--font-serif);
  }
  .count {
    color: var(--muted);
    font-size: var(--fs-help);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;
  }
  .first p {
    margin: 0;
    color: var(--muted);
  }
  .first h3 {
    margin-top: 8px;
    color: var(--ink);
    font: 600 20px var(--font-serif);
  }
  .first form {
    margin-top: 16px;
  }
  @media (prefers-reduced-motion: reduce) {
    .pill,
    .chip,
    .inbox,
    .head {
      transition: none;
    }
  }
</style>
