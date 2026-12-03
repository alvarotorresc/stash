<script lang="ts">
  import { Button } from '@stash/ui';
  import { attempt } from '../../lib/attempt';
  import type { Item, StashService } from '../../lib/service';

  interface Props {
    item: Item;
    service: StashService;
    online: boolean;
  }

  let { item, service, online }: Props = $props();

  // Null follows the saved note. Once the person types, the draft is theirs until it is saved:
  // a failed save, or a refresh from the network, never takes the text away.
  let draft = $state<string | null>(null);
  let error = $state<string | undefined>();
  let busy = $state(false);

  const value = $derived(draft ?? item.note);
  const dirty = $derived(draft !== null && draft !== item.note);

  async function save() {
    if (draft === null) return;
    busy = true;
    const failure = await attempt(() => service.setNote(item.id, draft ?? ''));
    busy = false;
    error = failure ?? undefined;
    if (!failure) draft = null;
  }
</script>

<div class="note">
  <div class="top">
    <label for="note-{item.id}">Nota propia</label>
    {#if dirty}<span class="pending">Sin guardar</span>{/if}
  </div>
  <textarea
    id="note-{item.id}"
    rows="3"
    placeholder="Añade una nota para ti"
    {value}
    oninput={(event) => {
      draft = event.currentTarget.value;
      error = undefined;
    }}></textarea>
  {#if error}<p class="alert" role="alert">{error} Tu texto sigue aquí.</p>{/if}
  {#if dirty}
    <div class="actions">
      <Button
        variant="primary"
        unavailable={!online || busy}
        onclick={save}
        aria-describedby={online ? undefined : 'note-why'}
      >
        Guardar nota
      </Button>
    </div>
    {#if !online}
      <p class="why" id="note-why">
        Sin conexión: tu texto se queda aquí hasta que puedas guardarlo.
      </p>
    {/if}
  {/if}
</div>

<style>
  .note {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  label {
    font-size: var(--fs-meta);
    font-weight: 700;
    color: var(--muted);
  }
  .pending {
    color: var(--important);
    font-size: var(--fs-meta);
    font-weight: 700;
  }
  textarea {
    width: 100%;
    min-height: 88px;
    padding: 10px 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-input);
    line-height: 1.4;
    resize: vertical;
  }
  textarea:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .alert,
  .why {
    margin: 0;
    font-size: var(--fs-help);
  }
  .alert {
    color: var(--danger);
  }
  .why {
    color: var(--muted);
  }
  .actions {
    display: flex;
  }
</style>
