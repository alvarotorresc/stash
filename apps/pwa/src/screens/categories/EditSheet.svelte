<script lang="ts">
  import { BottomSheet, Button, Icon, TextField } from '@stash/ui';
  import type { Category } from '../../lib/service';

  interface Props {
    open: boolean;
    /** The category being edited; kept while the sheet leaves. */
    category: Category | null;
    /** Names of the others at its level. */
    taken: string[];
    online: boolean;
    onclose: () => void;
    /** Returns false when it could not be saved (the failure says why). */
    onsave: (name: string, view: Category['view']) => Promise<boolean>;
  }

  let { open, category, taken, online, onclose, onsave }: Props = $props();

  let name = $state('');
  let view = $state<Category['view']>('list');
  let error = $state<string | null>(null);
  const isSub = $derived(category?.parentId != null);

  // A fresh copy every time it opens.
  $effect(() => {
    if (open && category) {
      name = category.name;
      view = category.view;
      error = null;
    }
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      error = 'Escribe un nombre.';
      return;
    }
    if (!online || !category) return;
    if (taken.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) {
      error = `Ya existe una ${isSub ? 'subcategoría' : 'categoría'} con ese nombre.`;
      return;
    }
    if (await onsave(trimmed, view)) onclose();
  }
</script>

<BottomSheet
  {open}
  {onclose}
  label={isSub ? 'Editar subcategoría' : 'Editar categoría'}
  title={isSub ? 'Editar subcategoría' : 'Editar categoría'}
>
  <form class="edit" onsubmit={save}>
    <TextField
      label="Nombre"
      bind:value={name}
      error={error ?? undefined}
      autocomplete="off"
      oninput={() => (error = null)}
    />
    {#if !isSub}
      <div class="view">
        <span class="cap" id="view-label">Ver como</span>
        <div class="seg" role="group" aria-labelledby="view-label">
          <button type="button" aria-pressed={view === 'list'} onclick={() => (view = 'list')}>
            <Icon name="all" size={20} />Lista
          </button>
          <button type="button" aria-pressed={view === 'photos'} onclick={() => (view = 'photos')}>
            <Icon name="grid" size={20} />Fotos
          </button>
        </div>
      </div>
    {/if}
    <Button type="submit" variant="primary" block unavailable={!online}>Guardar</Button>
    {#if !online}
      <p class="why">Sin conexión. Para cambiar algo hace falta red.</p>
    {/if}
  </form>
</BottomSheet>

<style>
  .edit {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-top: 4px;
  }
  .cap {
    display: block;
    margin-bottom: 6px;
    font-size: var(--fs-label);
    font-weight: 600;
  }
  .seg {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-control);
    background: var(--shelf);
  }
  .seg button {
    display: flex;
    flex: 1;
    gap: 8px;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 48px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .seg button:active {
    transform: scale(var(--press-scale));
  }
  .seg button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--on-accent);
  }
  .why {
    margin: -8px 0 0;
    color: var(--muted);
    font-size: var(--fs-help);
    text-align: center;
  }
</style>
