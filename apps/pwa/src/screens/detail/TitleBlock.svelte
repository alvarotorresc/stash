<script lang="ts">
  import { Button, IconButton, TextField } from '@stash/ui';
  import { attempt } from '../../lib/attempt';
  import type { Item, StashService } from '../../lib/service';

  interface Props {
    item: Item;
    service: StashService;
    online: boolean;
    /** Open to type a new title; the parent opens it from "Poner un título". */
    editing?: boolean;
  }

  let { item, service, online, editing = $bindable(false) }: Props = $props();

  let draft = $state('');
  let error = $state<string | undefined>();
  let busy = $state(false);

  $effect(() => {
    // Opened from outside: start from the title that is showing.
    if (editing && !busy && error === undefined && draft === '') draft = item.title;
  });

  function start() {
    draft = item.title;
    error = undefined;
    editing = true;
  }

  function stop() {
    editing = false;
    draft = '';
    error = undefined;
  }

  async function commit(next: string | null) {
    busy = true;
    const failure = await attempt(() => service.setTitle(item.id, next));
    busy = false;
    if (failure) error = failure;
    else stop();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const next = draft.trim();
    if (next === item.title) return stop();
    // Empty means the title the link brought.
    await commit(next === '' ? null : next);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      stop();
    }
  }
</script>

{#if editing}
  <div role="presentation" {onkeydown}>
    <form class="edit" onsubmit={save}>
      <TextField label="Título" bind:value={draft} {error} enterkeyhint="done" autofocus />
      {#if error}<p class="alert" role="alert">{error}</p>{/if}
      <div class="actions">
        <Button type="submit" variant="primary" disabled={busy}>Guardar</Button>
        <Button onclick={stop} disabled={busy}>Cancelar</Button>
      </div>
      {#if item.customTitle !== null}
        <Button variant="secondary" disabled={busy} onclick={() => commit(null)}>
          Volver al título original
        </Button>
      {/if}
    </form>
  </div>
{:else}
  <h2>
    <span class:url={item.status === 'unreadable'}>{item.title}</span>
    <IconButton
      icon="pencil"
      label="Editar título"
      disabled={!online}
      onclick={start}
      class="pencil"
    />
  </h2>
{/if}

<style>
  h2 {
    display: flex;
    gap: 4px;
    align-items: flex-start;
    margin: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-detail-title);
    font-weight: 600;
    line-height: 1.15;
  }
  h2 span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .url {
    font-family: var(--font-sans);
    font-size: 20px;
    word-break: break-all;
  }
  h2 :global(.pencil) {
    margin: -6px -8px 0 0;
  }
  h2 :global(.pencil:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .edit {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .alert {
    margin: 0;
    color: var(--danger);
    font-size: var(--fs-help);
  }
</style>
