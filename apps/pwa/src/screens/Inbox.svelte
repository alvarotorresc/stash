<script lang="ts">
  import { DestinationButton, Icon, ScreenTitle, rowExit } from '@stash/ui';
  import ItemCard from '../components/ItemCard.svelte';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import type { Category, Item } from '../lib/service';
  import { categoryTree, inbox, recentCategories } from '../lib/views';
  import AllPlaced from './inbox/AllPlaced.svelte';
  import ModeSwitch, { type InboxMode } from './inbox/ModeSwitch.svelte';
  import { SETTLE_MS, cardIn, cardOut, digit } from './inbox/motion';
  import OneCard from './inbox/OneCard.svelte';
  import PlaceSheet from './shared/PlaceSheet.svelte';
  import TabLayout from './TabLayout.svelte';

  const MODE_KEY = 'stash.inbox-mode';
  const DESTINATIONS = 5;
  const UNREADABLE = 'No se pudo leer el enlace. Puedes ponerle un título tú.';
  const QUEUED = 'Sin conexión. Se subirá y se leerá al volver.';

  const app = useApp();

  function loadMode(): InboxMode {
    try {
      return localStorage.getItem(MODE_KEY) === 'one' ? 'one' : 'list';
    } catch {
      return 'list';
    }
  }

  let mode = $state<InboxMode>(loadMode());
  let skipped = $state<string[]>([]);
  let sheetFor = $state<string | null>(null);
  let settling = false;

  const pending = $derived(inbox(app.items));
  // Skipped items go to the end, in the order they were skipped.
  const queue = $derived([
    ...pending.filter((item) => !skipped.includes(item.id)),
    ...skipped.flatMap((id) => pending.filter((item) => item.id === id)),
  ]);
  const current = $derived(queue[0]);
  const hasCategories = $derived(app.categories.length > 0);

  // The places used lately first; a few more from the shelf so the screen is never bare.
  const destinations = $derived.by(() => {
    const picked = recentCategories(app.categories, app.recent, DESTINATIONS);
    if (picked.length >= DESTINATIONS) return picked;
    const ids = new Set(picked.map((category) => category.id));
    const rest: Category[] = [];
    for (const node of categoryTree(app.categories, app.items)) {
      if (node.subcategories.length === 0) rest.push(node.category);
      for (const sub of node.subcategories) rest.push(sub.category);
    }
    return [...picked, ...rest.filter((category) => !ids.has(category.id))].slice(0, DESTINATIONS);
  });

  const message = (item: Item) =>
    item.description
      ? undefined
      : item.status === 'unreadable'
        ? UNREADABLE
        : item.status === 'queued'
          ? QUEUED
          : undefined;
  const forCard = (item: Item): Item => ({
    ...item,
    description: item.description || message(item) || '',
  });

  function setMode(next: InboxMode) {
    mode = next;
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // Private mode: the choice just lasts until the page closes.
    }
  }

  function openSheet(id: string) {
    sheetFor = id;
    app.router.openOverlay(() => {
      sheetFor = null;
    });
  }

  function closeSheet() {
    sheetFor = null;
    app.router.closeOverlay();
  }

  async function placeCurrent(categoryId: string) {
    if (settling || !current) return;
    settling = true;
    await app.placeUndoable(current.id, categoryId);
    setTimeout(() => (settling = false), SETTLE_MS());
  }

  function skipCurrent() {
    if (settling || !current || queue.length < 2) return;
    skipped = [...skipped.filter((id) => id !== current.id), current.id];
  }
</script>

<TabLayout active="inbox">
  <ScreenTitle title="Bandeja" />
  <LoadGate>
    <ModeSwitch value={mode} onchange={setMode} />
    <div class="counter">
      {#key pending.length}
        <p class="count" in:digit out:digit={{ out: true }}>{pending.length} por colocar</p>
      {/key}
    </div>

    {#if pending.length === 0}
      <AllPlaced />
    {:else if mode === 'list'}
      <div class="cards" role="list" aria-label="Por colocar">
        {#each pending as item (item.id)}
          <div class="slot" out:rowExit>
            <ItemCard item={forCard(item)}>
              {#snippet footer()}
                <DestinationButton
                  class="place-btn"
                  label="Colocar"
                  icon="shelf"
                  aria-label="Colocar: {item.title}"
                  onclick={() => openSheet(item.id)}
                />
              {/snippet}
            </ItemCard>
          </div>
        {/each}
      </div>
    {:else if current}
      <div class="one">
        <div class="stage">
          {#key current.id}
            <div class="swap" in:cardIn out:cardOut>
              <OneCard item={current} message={message(current)} />
            </div>
          {/key}
        </div>
        <div class="bar">
          <h2>Colocar en</h2>
          <button type="button" class="skip" disabled={queue.length < 2} onclick={skipCurrent}>
            Saltar
          </button>
        </div>
        {#if hasCategories}
          <div class="dests">
            {#each destinations as category (category.id)}
              <DestinationButton
                class="dest-one"
                label={category.name}
                hint={category.parentId ? app.categoryName(category.parentId) : undefined}
                onclick={() => placeCurrent(category.id)}
              />
            {/each}
            <DestinationButton
              class="dest-one"
              label="Otra…"
              other
              icon="shelf"
              onclick={() => current && openSheet(current.id)}
            />
          </div>
        {:else}
          <div class="first">
            <Icon name="shelf" size={32} />
            <h3>Todavía no hay categorías</h3>
            <p>Crea una para empezar a ordenar. Lo que guardes antes irá a la Bandeja.</p>
            <DestinationButton
              label="Crear categoría"
              other
              icon="plus"
              onclick={() => current && openSheet(current.id)}
            />
          </div>
        {/if}
      </div>
    {/if}
  </LoadGate>
</TabLayout>

<PlaceSheet itemId={sheetFor} onclose={closeSheet} onplaced={closeSheet} />

<style>
  /* The old line and the new one share a cell while they swap. */
  .counter {
    display: grid;
    margin: 12px 20px;
  }
  .count {
    grid-area: 1 / 1;
    margin: 0;
    color: var(--muted);
    font-size: 15px;
  }
  .cards :global(.place-btn) {
    flex-direction: row;
    gap: 8px;
    align-items: center;
    min-height: var(--target);
    padding: 0 16px;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 0 12px;
  }
  .one {
    padding: 0 12px;
  }
  /* Old and new card share one cell, so the fade-out does not push the fade-in down. */
  .stage {
    display: grid;
  }
  .swap {
    grid-area: 1 / 1;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 12px 0 4px;
  }
  .bar h2 {
    margin: 0 8px;
    color: var(--muted);
    font: 700 var(--fs-help) var(--font-sans);
    letter-spacing: 0;
  }
  .skip {
    min-width: var(--target);
    min-height: var(--target);
    padding: 0 12px;
    border: 0;
    background: none;
    color: var(--ink);
    font: 700 var(--fs-button) var(--font-sans);
    cursor: pointer;
    touch-action: manipulation;
  }
  .skip:disabled {
    color: var(--muted);
    cursor: default;
    opacity: 0.6;
  }
  .dests {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap-dest);
  }
  .dests :global(.dest-one small) {
    order: -1;
  }
  .first {
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
    padding: 24px 8px 0;
    color: var(--muted);
    text-align: center;
  }
  .first h3 {
    margin: 0;
    color: var(--ink);
    font: 600 20px var(--font-serif);
  }
  .first p {
    max-width: 30ch;
    margin: 0 0 8px;
  }
</style>
