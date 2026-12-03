<script lang="ts">
  import { Button, EmptyState, Icon, InlineNotice, Spinner } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';
  import { SOURCE_LABELS, timeAgo, withoutTitle } from '../lib/format';
  import type { Item, ItemDetail } from '../lib/service';
  import { toHttpUrl } from '../share';
  import DetailBar from './detail/DetailBar.svelte';
  import DetailHero from './detail/DetailHero.svelte';
  import NoteBlock from './detail/NoteBlock.svelte';
  import TitleBlock from './detail/TitleBlock.svelte';
  import ToggleRow from './detail/ToggleRow.svelte';

  let { id }: { id: string } = $props();
  const app = useApp();

  const current = $derived(app.item(id));
  // Kept while the item is being deleted, so the screen does not flash "ya no está" on the way out.
  let last = $state<Item | undefined>();
  let deleting = $state(false);
  const item = $derived(current ?? (deleting ? last : undefined));
  $effect(() => {
    if (current) last = current;
  });

  let summary = $state('');
  let loaded = $state(false);
  let editingTitle = $state(false);

  // The summary is not in the list: it is asked for when the screen opens and after each change.
  $effect(() => {
    void app.items;
    void app.service.getItem(id).then((detail: ItemDetail | null) => {
      if (!detail) return;
      summary = detail.summary;
      loaded = true;
    });
  });

  // Plain text, never HTML. Until the full text arrives the short description stands in.
  const full = $derived(loaded ? summary || (item?.description ?? '') : (item?.description ?? ''));
  const text = $derived(item ? withoutTitle(full, item) : full);
  const href = $derived(item ? toHttpUrl(item.url) : null);
  const unreadable = $derived(item?.status === 'unreadable');
  const path = $derived(item ? app.categoryPath(item.categoryId) : undefined);
  const topName = $derived.by(() => {
    const category = app.categories.find((entry) => entry.id === item?.categoryId);
    return category?.parentId ? app.categoryName(category.parentId) : category?.name;
  });
  const by = $derived(
    item
      ? `${SOURCE_LABELS[item.source]}${item.origin ? `, ${item.origin}` : ''} · guardado ${timeAgo(item.savedAt, Date.now())}`
      : '',
  );

  /** Asking again for the page of a link that could not be read. */
  let retry = $state<'idle' | 'reading' | 'failed'>('idle');

  // Another item, or one that reads now: start clean.
  $effect(() => {
    void id;
    retry = 'idle';
  });

  async function readAgain() {
    if (!item || retry === 'reading' || !app.online) return;
    const target = item.id;
    retry = 'reading';
    const found = await app.service.retryExtraction(target).catch(() => false);
    if (target !== id) return;
    retry = found ? 'idle' : 'failed';
    if (found) await app.refresh();
  }

  async function remove() {
    if (!item) return;
    deleting = true;
    if (await app.discard(item.id)) app.router.back();
    else deleting = false;
  }
</script>

<DetailBar
  title={topName ?? 'Ficha'}
  online={app.online}
  onback={() => app.router.back()}
  ondelete={item ? remove : undefined}
/>

{#if !item && app.loadFailed}
  <main class="content">
    <InlineNotice icon="cloud_off" title="No se ha podido cargar el guardado">
      Lo guardado no se ha perdido. Vuelve a intentarlo en un momento.
    </InlineNotice>
    <div><Button onclick={() => app.refresh()}>Reintentar</Button></div>
  </main>
{:else if !item && app.loading}
  <main class="content" aria-busy="true">
    <div class="wait" role="status">
      <span class="visually-hidden">Cargando la ficha</span>
      <div class="sk hero"></div>
      <div class="sk line"></div>
      <div class="sk line short"></div>
    </div>
  </main>
{:else if !item}
  <main class="content">
    <EmptyState
      title="Este guardado ya no está"
      text="Puede que lo hayas borrado en otro dispositivo."
    />
    <div class="back"><Button onclick={() => app.router.back()}>Volver a la lista</Button></div>
  </main>
{:else}
  <main class="scroll">
    <DetailHero {item} />
    <div class="body">
      {#if !app.online}
        <InlineNotice icon="cloud_off" title="Sin conexión">
          Puedes leer la ficha. Para cambiar algo hace falta red.
        </InlineNotice>
      {/if}
      <section class="card">
        <TitleBlock {item} service={app.service} online={app.online} bind:editing={editingTitle} />
        <p class="by">{by}</p>
        {#if unreadable}
          <div class="msg" role="status">
            {#if retry === 'reading'}<Spinner size={22} />{:else}<Icon
                name="unlink"
                size={22}
              />{/if}
            <div>
              <b>{retry === 'failed' ? 'Sigue sin poder leerse' : 'No se pudo leer este enlace'}</b>
              <p>
                {retry === 'reading'
                  ? 'Leyendo el enlace…'
                  : 'El enlace está guardado y se abre igual.'}
              </p>
            </div>
          </div>
          <div class="put">
            <Button unavailable={!app.online || retry === 'reading'} onclick={readAgain}>
              Reintentar
            </Button>
            {#if !editingTitle}
              <Button icon="pencil" unavailable={!app.online} onclick={() => (editingTitle = true)}>
                Poner un título
              </Button>
            {/if}
          </div>
        {:else if item.status === 'queued'}
          <p class="cap">Se subirá y se leerá al volver la conexión.</p>
        {:else if text}
          <p class="cap">{text}</p>
        {/if}
      </section>
      <section class="card"><NoteBlock {item} service={app.service} online={app.online} /></section>
      <button
        type="button"
        class="group choice"
        disabled={!app.online}
        aria-label={`Categoría: ${path ?? 'En la Bandeja'}. Cambiar`}
        onclick={() => app.openSheet({ variant: 'place', itemId: item.id })}
      >
        <span class="strong">{path ?? 'En la Bandeja'}</span>
        <span class="end"><small>Cambiar</small><Icon name="chevron_right" /></span>
      </button>
      <div class="group">
        <ToggleRow
          label="Importante"
          icon="star"
          amber
          checked={item.starred}
          disabled={!app.online}
          onchange={(value) => void app.setStarred(item.id, value)}
        />
        <ToggleRow
          label="Visto"
          icon="check_circle"
          checked={item.read}
          disabled={!app.online}
          onchange={(value) => void (value ? app.markRead(item.id) : app.markUnread(item.id))}
        />
      </div>
    </div>
  </main>
  <div class="bottom">
    {#if href}
      <a class="open" {href} target="_blank" rel="noopener noreferrer">
        <Icon name="open_in_new" size={20} />Abrir original
      </a>
    {:else}
      <Button variant="primary" block unavailable>Abrir original</Button>
    {/if}
  </div>
{/if}

<style>
  .scroll,
  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .content {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
  }
  .back {
    padding: 12px 20px;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--gap-block);
    padding: 12px 16px;
  }
  .card {
    padding: 14px 16px 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius-block);
    background: var(--surface);
  }
  .by {
    margin: 6px 0 0;
    color: var(--muted);
    font-size: var(--fs-desc);
  }
  .cap {
    max-width: 60ch;
    margin: 12px 0 0;
    font-size: 16px;
    line-height: 24px;
    /* Plain text with the line breaks the link brought. */
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .msg {
    display: flex;
    gap: 10px;
    margin-top: 14px;
    padding: 12px;
    border-radius: var(--radius-control);
    background: var(--shelf);
  }
  .msg p {
    margin: 2px 0 0;
    color: var(--muted);
    font-size: var(--fs-help);
  }
  .put {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .group {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--surface);
  }
  .group:not(.choice) > :global(* + *) {
    border-top: 1px solid var(--line);
  }
  .choice {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 0 16px;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }
  .choice:disabled {
    color: var(--muted);
    cursor: not-allowed;
  }
  .strong {
    font-weight: 700;
  }
  .end {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  small {
    color: var(--muted);
    font-size: var(--fs-desc);
  }
  .bottom {
    flex: none;
    padding: 10px 16px calc(14px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--line);
    background: var(--surface);
  }
  .open {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 52px;
    border-radius: var(--radius-control);
    background: var(--accent);
    color: var(--on-accent);
    font-size: var(--fs-button);
    font-weight: 700;
    text-decoration: none;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .open:active {
    transform: scale(var(--press-scale));
  }
  /* The wait only shows if it lasts: no flash for a fast load. */
  .wait {
    display: flex;
    flex-direction: column;
    gap: 12px;
    opacity: 0;
    animation: show var(--dur-fast) linear 400ms forwards;
  }
  .sk {
    border-radius: var(--radius-block);
    background: var(--line);
  }
  .hero {
    height: 136px;
  }
  .line {
    height: 20px;
  }
  .short {
    width: 60%;
  }
  @keyframes show {
    to {
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .open {
      transition: none;
    }
  }
</style>
