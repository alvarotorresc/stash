<script lang="ts">
  import { Button, DetailBlock, EmptyState, FilterChip, SubpageBar, TextField } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';
  import { SOURCE_LABELS, openOriginal, timeAgo } from '../lib/format';
  import type { ItemDetail } from '../lib/service';

  let { id }: { id: string } = $props();
  const app = useApp();

  const item = $derived(app.item(id));
  let summary = $state('');
  let loaded = $state(false);
  let title = $state('');
  let note = $state('');

  // The summary is not in the list: it is asked for when the screen opens and after each change.
  $effect(() => {
    void app.items;
    void app.service.getItem(id).then((detail: ItemDetail | null) => {
      if (!detail) return;
      summary = detail.summary;
      loaded = true;
    });
  });

  // The fields follow the saved values until the user starts typing in them.
  let editingTitle = false;
  let editingNote = false;
  $effect(() => {
    if (!editingTitle) title = item?.customTitle ?? item?.title ?? '';
  });
  $effect(() => {
    if (!editingNote) note = item?.note ?? '';
  });

  async function saveTitle() {
    editingTitle = false;
    if (!item) return;
    const next = title.trim();
    // Same as the extracted title, or empty: back to the extracted one.
    if (next === (item.customTitle ?? item.title)) return;
    await app.change(() => app.service.setTitle(item.id, next === '' ? null : next));
  }

  async function saveNote() {
    editingNote = false;
    if (item && note !== item.note) await app.change(() => app.service.setNote(item.id, note));
  }

  async function remove() {
    if (item && (await app.discard(item.id))) app.router.back();
  }
</script>

<SubpageBar title="Ficha" onback={() => app.router.back()} />
<main class="content">
  {#if !item}
    <EmptyState
      title="Este guardado ya no está"
      text="Puede que lo hayas borrado en otro dispositivo."
    />
  {:else}
    <DetailBlock label="Título">
      <TextField
        label="Título"
        bind:value={title}
        onfocus={() => (editingTitle = true)}
        onblur={saveTitle}
      />
    </DetailBlock>
    <DetailBlock label="Tipo y origen">
      <p class="text">
        {item.status === 'unreadable' ? 'Enlace' : item.typeLabel} ·
        {SOURCE_LABELS[item.source]}{item.origin ? `, ${item.origin}` : ''} · guardado
        {timeAgo(item.savedAt, Date.now())}
      </p>
    </DetailBlock>
    {#if item.description}
      <DetailBlock label="Descripción"><p class="text">{item.description}</p></DetailBlock>
    {/if}
    {#if loaded && summary}
      <DetailBlock label="Resumen"><p class="text">{summary}</p></DetailBlock>
    {/if}
    <DetailBlock label="Nota propia">
      <textarea
        class="note"
        aria-label="Nota propia"
        rows="4"
        bind:value={note}
        onfocus={() => (editingNote = true)}
        onblur={saveNote}></textarea>
    </DetailBlock>
    <DetailBlock
      variant="row"
      label="Categoría"
      hint={app.categoryPath(item.categoryId) ?? 'En la Bandeja'}
      onclick={() => app.openSheet({ variant: 'place', itemId: item.id })}
    />
    <div class="actions">
      <FilterChip
        label="Importante"
        leading="star"
        pressed={item.starred}
        onclick={() => void app.setStarred(item.id, !item.starred)}
      />
      <FilterChip
        label="Visto"
        leading="check"
        pressed={item.read}
        onclick={() => void (item.read ? app.markUnread(item.id) : app.markRead(item.id))}
      />
    </div>
    <div class="actions">
      <Button variant="primary" icon="open_in_new" onclick={() => openOriginal(item.url)}>
        Abrir original
      </Button>
      <Button variant="danger" onclick={remove}>Borrar</Button>
    </div>
  {/if}
</main>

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
  .text {
    margin: 0;
    /* Plain text with the line breaks the link brought. */
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .note {
    width: 100%;
    font: inherit;
    resize: vertical;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
