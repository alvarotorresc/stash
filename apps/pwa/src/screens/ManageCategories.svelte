<script lang="ts">
  import { cubicOut } from 'svelte/easing';
  import { flip } from 'svelte/animate';
  import { prefersReducedMotion } from 'svelte/motion';
  import { Button, DURATION, Dialog, Icon, IconButton, InlineNotice, SubpageBar } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';
  import { savedCount } from '../lib/format';
  import type { Category } from '../lib/service';
  import { categoryTree } from '../lib/views';
  import AddRow from './categories/AddRow.svelte';
  import CategoriesEmpty from './categories/CategoriesEmpty.svelte';
  import EditSheet from './categories/EditSheet.svelte';

  const app = useApp();
  const tree = $derived(categoryTree(app.categories, app.items));
  const online = $derived(app.online);
  const roots = $derived(tree.map((node) => node.category));

  /** Where the inline field is open: under a category, or at the end for a new one. */
  let adding = $state<{ parentId: string | null } | null>(null);
  let editing = $state<Category | null>(null);
  let editOpen = $state(false);
  let confirming = $state<{ category: Category; count: number; subs: number } | null>(null);

  const flipOptions = () => ({
    duration: prefersReducedMotion.current ? 0 : DURATION.base,
    easing: cubicOut,
  });

  const siblingsOf = (category: Category) =>
    category.parentId === null
      ? roots
      : (tree.find((node) => node.category.id === category.parentId)?.subcategories ?? []).map(
          (sub) => sub.category,
        );

  const kindOf = (category: Category) =>
    category.parentId === null ? 'categoría' : 'subcategoría';

  async function create(name: string, parentId: string | null) {
    const done = await app.change(() => app.service.createCategory(name, parentId));
    if (done && parentId !== null) adding = null;
    return done;
  }

  /** Moves one place up or down among the siblings of its level. */
  function move(category: Category, by: -1 | 1) {
    if (!online) return;
    const ids = siblingsOf(category).map((entry) => entry.id);
    const at = ids.indexOf(category.id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= ids.length) return;
    [ids[at], ids[to]] = [ids[to] as string, ids[at] as string];
    void app.change(() => app.service.reorderCategories(ids));
  }

  function edit(category: Category) {
    if (!online) return;
    editing = category;
    editOpen = true;
  }

  async function save(name: string, view: Category['view']) {
    const target = editing;
    if (!target) return false;
    return app.change(async () => {
      if (name !== target.name) await app.service.renameCategory(target.id, name);
      if (target.parentId === null && view !== target.view) {
        await app.service.setCategoryView(target.id, view);
      }
    });
  }

  function ask(category: Category, count: number, subs: number) {
    if (online) confirming = { category, count, subs };
  }

  async function confirmDelete() {
    const target = confirming;
    if (!target || !online) return;
    confirming = null;
    await app.change(() => app.service.deleteCategory(target.category.id));
  }

  /** What deleting does, in a sentence, with the count. */
  function consequence({ count, subs }: { count: number; subs: number }) {
    const back =
      count === 0
        ? 'No tiene guardados.'
        : count === 1
          ? 'Su guardado vuelve a la Bandeja.'
          : `Sus ${count} guardados vuelven a la Bandeja.`;
    if (subs === 0) return back;
    const gone = subs === 1 ? 'se borra su subcategoría' : `se borran sus ${subs} subcategorías`;
    return count === 0
      ? `${back} ${gone[0]!.toUpperCase()}${gone.slice(1)}.`
      : `${back.slice(0, -1)} y ${gone}.`;
  }
</script>

{#snippet row(category: Category, count: number, subs: number, siblings: Category[])}
  {@const at = siblings.findIndex((entry) => entry.id === category.id)}
  {@const label = category.name}
  <div class="row" class:sub={category.parentId !== null}>
    <span class="nm">
      <span class="name">{label}</span>
      <small>
        {savedCount(count)}{#if category.parentId === null}{subs > 0
            ? `, ${subs} ${subs === 1 ? 'subcategoría' : 'subcategorías'}`
            : ''} · {category.view === 'photos' ? 'Fotos' : 'Lista'}{/if}
      </small>
    </span>
    <IconButton
      icon="up"
      label="Subir {label}"
      aria-disabled={!online || at <= 0}
      onclick={() => move(category, -1)}
    />
    <IconButton
      icon="down"
      label="Bajar {label}"
      aria-disabled={!online || at === siblings.length - 1}
      onclick={() => move(category, 1)}
    />
    <IconButton
      icon="pencil"
      label="{category.parentId === null ? 'Editar' : 'Renombrar'} {label}"
      aria-disabled={!online}
      onclick={() => edit(category)}
    />
    <IconButton
      icon="trash"
      label="Borrar {label}"
      class="del"
      aria-disabled={!online}
      onclick={() => ask(category, count, subs)}
    />
  </div>
{/snippet}

<SubpageBar title="Gestionar categorías" onback={() => app.router.back({ name: 'categories' })} />
<main class="content">
  {#if !online}
    <InlineNotice icon="cloud_off" title="Sin conexión">
      Puedes ver tus categorías. Para crear o cambiar algo hace falta red.
    </InlineNotice>
  {/if}

  {#if tree.length === 0}
    <CategoriesEmpty
      title="Todavía no hay categorías"
      text="Crea una para empezar a ordenar. Lo que guardes antes irá a la Bandeja."
    />
  {:else}
    <p class="help">
      Un nivel de subcategorías. Ordena con las flechas; el lápiz renombra y elige cómo se ve.
    </p>
  {/if}

  {#each tree as node (node.category.id)}
    <section class="grp" aria-label={node.category.name} animate:flip={flipOptions()}>
      {@render row(node.category, node.count, node.subcategories.length, roots)}
      {#each node.subcategories as sub (sub.category.id)}
        <div animate:flip={flipOptions()}>
          {@render row(
            sub.category,
            sub.count,
            0,
            node.subcategories.map((entry) => entry.category),
          )}
        </div>
      {/each}
      {#if adding && adding.parentId === node.category.id}
        <AddRow
          label="Nombre de la subcategoría"
          taken={node.subcategories.map((sub) => sub.category.name)}
          duplicate="Ya existe una subcategoría con ese nombre."
          {online}
          autofocus
          onsubmit={(name) => create(name, node.category.id)}
          oncancel={() => (adding = null)}
        />
      {:else}
        <button
          type="button"
          class="add-sub"
          aria-disabled={!online}
          onclick={() => online && (adding = { parentId: node.category.id })}
        >
          <Icon name="add" size={20} />Añadir subcategoría
          <span class="sr">en {node.category.name}</span>
        </button>
      {/if}
    </section>
  {/each}

  {#if tree.length === 0 || (adding && adding.parentId === null)}
    <div class="grp">
      <AddRow
        label="Nueva categoría"
        taken={roots.map((category) => category.name)}
        duplicate="Ya existe una categoría con ese nombre."
        {online}
        autofocus={tree.length > 0}
        onsubmit={(name) => create(name, null)}
        oncancel={tree.length > 0 ? () => (adding = null) : undefined}
      />
    </div>
  {:else}
    <div class="new">
      <Button
        variant="primary"
        icon="add"
        unavailable={!online}
        onclick={() => (adding = { parentId: null })}>Nueva categoría</Button
      >
    </div>
  {/if}
</main>

<EditSheet
  open={editOpen}
  category={editing}
  taken={editing
    ? siblingsOf(editing)
        .filter((entry) => entry.id !== editing?.id)
        .map((entry) => entry.name)
    : []}
  {online}
  onclose={() => (editOpen = false)}
  onsave={save}
/>

<Dialog
  open={confirming !== null}
  title="Borrar {confirming?.category.name ?? ''}"
  onclose={() => (confirming = null)}
>
  {#if confirming}
    <p class="consequence">{consequence(confirming)}</p>
    <div class="actions">
      <Button variant="danger-solid" block unavailable={!online} onclick={confirmDelete}>
        Borrar {kindOf(confirming.category)}
      </Button>
      <Button block onclick={() => (confirming = null)}>Cancelar</Button>
    </div>
  {/if}
</Dialog>

<style>
  .content {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 12px 12px 24px;
    overflow-y: auto;
    overscroll-behavior: contain;
    animation: fade-in var(--dur-fast) var(--ease-out);
  }
  .help {
    margin: 0 4px;
    color: var(--muted);
    font-size: var(--fs-help);
  }
  .grp {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-block);
    background: var(--surface);
  }
  .row {
    display: flex;
    gap: 0;
    align-items: center;
    min-height: 56px;
    padding-left: 16px;
    border-bottom: 1px solid var(--line);
  }
  .row.sub {
    padding-left: 32px;
    background: var(--bg);
  }
  .nm {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    padding: 6px 0;
    line-height: 1.25;
  }
  .name {
    overflow: hidden;
    font-weight: 700;
    text-overflow: ellipsis;
  }
  small {
    color: var(--muted);
    font-size: 13px;
  }
  .row :global(.ib) {
    color: var(--muted);
  }
  .row :global(.ib.del) {
    color: var(--danger);
  }
  .row :global(.ib[aria-disabled='true']) {
    opacity: 0.4;
  }
  .add-sub {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    min-height: 48px;
    padding: 0 16px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }
  .add-sub[aria-disabled='true'] {
    opacity: 0.4;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .new {
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .actions {
    display: grid;
    gap: 8px;
  }
  .consequence {
    margin: 0 0 16px;
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
</style>
