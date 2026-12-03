<script lang="ts">
  import { onMount } from 'svelte';
  import {
    AccountForm,
    Button,
    Chip,
    EmptyState,
    IconButton,
    Icon,
    InlineNotice,
    SavedCard,
    Spinner,
    SubpageBar,
    Thumbnail,
    KIND_LABELS,
  } from '@stash/ui';
  import {
    AccountError,
    toHttpUrl,
    type CategoryOption,
    type Classification,
    type ItemDetail,
    type ListedItem,
    type Page,
    type PopupService,
    type SaveResult,
  } from '../../lib/service';

  interface Props {
    service: PopupService;
    /** Closing the popup never undoes anything. */
    onclose: () => void;
    /** Where Abrir Stash goes. */
    appUrl?: string;
  }

  let { service, onclose, appUrl = 'https://stash.alvarotc.com' }: Props = $props();

  type View =
    | { name: 'loading' }
    | { name: 'signed-out' }
    | { name: 'saving'; page: Page }
    | { name: 'saved'; item: SaveResult }
    | { name: 'unsupported' }
    | { name: 'list'; items: ListedItem[] | null; failed: boolean }
    | { name: 'reading'; id: string; detail: ItemDetail | null | undefined };

  let view = $state<View>({ name: 'loading' });
  let email = $state('');
  let password = $state('');
  let error = $state<string | undefined>(undefined);
  let busy = $state(false);
  let categories = $state<CategoryOption[]>([]);
  let saveFailed = $state(false);
  /** Where Volver goes from the list: the save, or nothing to go back to. */
  let home = $state<View>({ name: 'unsupported' });

  const ERRORS: Record<AccountError['code'], string> = {
    'invalid-credentials': 'El email o la contraseña no son correctos.',
    'rate-limited': 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
    offline: 'Sin conexión. Para entrar hace falta red.',
    'no-access': 'Stash necesita permiso para hablar con stash.alvarotc.com. Acéptalo para entrar.',
  };
  const message = (failure: unknown) =>
    failure instanceof AccountError
      ? ERRORS[failure.code]
      : 'Algo ha fallado. Vuelve a intentarlo en un momento.';

  onMount(async () => {
    const session = await service.getSession();
    if (session) await afterUnlock();
    else {
      email = service.lastEmail() ?? '';
      view = { name: 'signed-out' };
    }
  });

  /** Links picked from the menu while locked are saved first, then the open tab. */
  async function afterUnlock() {
    await service.savePendingLinks().catch(() => 0);
    await saveTab();
  }

  async function saveTab() {
    const page = await service.currentTab();
    const url = toHttpUrl(page?.url);
    if (!page || !url) {
      view = { name: 'unsupported' };
      return;
    }
    // Title and domain come from the tab at once; the ring turns while it saves.
    view = { name: 'saving', page };
    saveFailed = false;
    try {
      const [item, loadedCategories] = await Promise.all([
        service.save({ ...page, url }),
        service.listCategories(),
      ]);
      categories = loadedCategories;
      view = { name: 'saved', item };
      home = view;
    } catch {
      saveFailed = true;
    }
  }

  async function submit() {
    if (view.name !== 'signed-out') return;
    if (!email.trim() || !password) {
      error = 'Escribe tu email y tu contraseña.';
      return;
    }
    busy = true;
    error = undefined;
    try {
      await service.login(email, password);
      password = '';
      await afterUnlock();
    } catch (failure) {
      error = message(failure);
    } finally {
      busy = false;
    }
  }

  async function logout() {
    try {
      await service.logout();
    } catch {
      // The session may already be gone; the login screen is still the right place.
    }
    password = '';
    email = '';
    error = undefined;
    view = { name: 'signed-out' };
  }

  async function openList() {
    view = { name: 'list', items: null, failed: false };
    try {
      view = { name: 'list', items: await service.listItems(), failed: false };
    } catch {
      view = { name: 'list', items: null, failed: true };
    }
  }

  async function openItem(id: string) {
    view = { name: 'reading', id, detail: undefined };
    try {
      view = { name: 'reading', id, detail: await service.getItem(id) };
    } catch {
      view = { name: 'reading', id, detail: null };
    }
  }

  function change(classification: Classification) {
    if (view.name !== 'saved') return;
    view = { name: 'saved', item: { ...view.item, ...classification } };
    home = view;
    void service.classify(view.item.id, classification);
  }

  const tops = $derived(categories.filter((category) => category.parentId === null));
  const placeOf = (categoryId: string | null) => {
    const chosen = categories.find((category) => category.id === categoryId);
    const top = chosen?.parentId
      ? categories.find((entry) => entry.id === chosen.parentId)
      : chosen;
    return { chosen, top, sub: chosen?.parentId ? chosen : undefined };
  };
  const subsOf = (topId: string | undefined) =>
    categories.filter((category) => category.parentId === topId);
  /** "Bandeja", "Recetas" or "Recetas › Postres": where the save went. */
  const destination = (categoryId: string | null) => {
    const { top, sub } = placeOf(categoryId);
    if (!top) return 'la Bandeja';
    return sub ? `${top.name} › ${sub.name}` : top.name;
  };

  /** Picking the one already chosen goes back one step: subcategory to category, category to Bandeja. */
  function pickTop(item: SaveResult, id: string) {
    const { top, sub } = placeOf(item.categoryId);
    change({ categoryId: top?.id === id && !sub ? null : id });
  }
  function pickSub(item: SaveResult, id: string) {
    const { top, sub } = placeOf(item.categoryId);
    change({ categoryId: sub?.id === id ? (top?.id ?? null) : id });
  }

  async function toggleSeen(id: string, read: boolean) {
    if (view.name !== 'list' || !view.items) return;
    const mark = (value: boolean) => {
      if (view.name !== 'list' || !view.items) return;
      view = { ...view, items: view.items.map((i) => (i.id === id ? { ...i, read: value } : i)) };
    };
    mark(read);
    try {
      await service.setRead(id, read);
    } catch {
      mark(!read);
    }
  }

  const domainOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.defaultPrevented) onclose();
  }
</script>

<svelte:window {onkeydown} />

<div class="popup" class:flush={view.name === 'list' || view.name === 'reading'}>
  {#if view.name === 'list' || view.name === 'reading'}
    <!-- The list and the reading view bring their own bar. -->
  {:else}
    <header class="hd">
      <span class="word">Stash</span>
      <span class="hd-acts">
        {#if view.name !== 'loading' && view.name !== 'signed-out'}
          <IconButton icon="logout" label="Cerrar sesión" onclick={logout} />
        {/if}
        <IconButton icon="close" label="Cerrar" onclick={onclose} />
      </span>
    </header>
  {/if}

  {#if view.name === 'loading'}
    <p class="visually-hidden" role="status">Cargando</p>
  {:else if view.name === 'signed-out'}
    <h1 class="visually-hidden">Entrar</h1>
    <p class="lead">Entra para guardar páginas en tu Stash.</p>
    <AccountForm
      submitLabel="Entrar"
      passwordMode="current"
      bind:email
      bind:password
      {error}
      {busy}
      onsubmit={submit}
    />
    <p class="switch">
      ¿No tienes cuenta?
      <a class="link" href={appUrl} target="_blank" rel="noopener noreferrer">
        Créala en la web de Stash
      </a>
    </p>
  {:else if view.name === 'unsupported'}
    <h1 class="visually-hidden">Guardar página</h1>
    <InlineNotice icon="link_off" title="Esta página no se puede guardar">
      Stash guarda páginas web (las que empiezan por http o https).
    </InlineNotice>
    <div class="acts"><Button block onclick={openList}>Sin ver</Button></div>
  {:else if view.name === 'saving'}
    <h1 class="visually-hidden">Guardar página</h1>
    <div class="item" role="status">
      <Thumbnail tone={1} size={56} />
      <div class="tx">
        {#if saveFailed}
          <p class="state err">No se ha podido guardar</p>
        {:else}
          <p class="state"><Spinner />Guardando…</p>
        {/if}
        <p class="t">{view.page.title}</p>
        <p class="d">{domainOf(view.page.url)}</p>
      </div>
    </div>
    {#if saveFailed}
      <div class="acts"><Button variant="primary" block onclick={saveTab}>Reintentar</Button></div>
    {/if}
  {:else if view.name === 'saved'}
    {@const item = view.item}
    {@const place = placeOf(item.categoryId)}
    {@const subs = subsOf(place.top?.id)}
    <h1 class="visually-hidden">Guardar página</h1>
    <div class="item">
      <Thumbnail src={item.thumbnail.src} tone={item.thumbnail.tone} size={56} />
      <div class="tx">
        <p class="state ok" role="status">
          <Icon name="check" size={20} />{item.alreadySaved ? 'Ya estaba guardado' : 'Guardado'} en {destination(
            item.categoryId,
          )}
        </p>
        <p class="t">{item.title}</p>
        <p class="d">{item.domain}</p>
      </div>
    </div>

    <section class="block" aria-labelledby="where">
      <h2 id="where" class="h">Categoría</h2>
      <div class="chips" role="group" aria-label="Categoría">
        <Chip selected={place.top === undefined} onclick={() => change({ categoryId: null })}>
          Bandeja
        </Chip>
        {#each tops as category (category.id)}
          <Chip selected={place.top?.id === category.id} onclick={() => pickTop(item, category.id)}>
            {category.name}
          </Chip>
        {/each}
      </div>
      {#if subs.length > 0}
        <h2 class="h sub">Subcategoría</h2>
        <div class="chips" role="group" aria-label="Subcategoría">
          {#each subs as sub (sub.id)}
            <Chip selected={place.sub?.id === sub.id} onclick={() => pickSub(item, sub.id)}>
              {sub.name}
            </Chip>
          {/each}
        </div>
      {/if}
      {#if !place.top}<p class="hint">Si no eliges nada, se queda en la Bandeja.</p>{/if}
    </section>

    <div class="chips">
      <Chip icon="star" selected={item.starred} onclick={() => change({ starred: !item.starred })}>
        Importante
      </Chip>
    </div>

    <div class="acts">
      <Button onclick={openList}>Sin ver</Button>
      <Button variant="primary" onclick={onclose}>Listo</Button>
    </div>
    <a class="open" href={appUrl} target="_blank" rel="noopener noreferrer">Abrir Stash</a>
  {:else if view.name === 'list'}
    <SubpageBar title="Sin ver" onback={() => (view = home)} />
    {#if view.failed}
      <InlineNotice icon="cloud_off" title="No se ha podido cargar la lista">
        Revisa la conexión y vuelve a intentarlo.
      </InlineNotice>
      <div class="acts"><Button block onclick={openList}>Reintentar</Button></div>
    {:else if view.items === null}
      <p class="state" role="status"><Spinner />Cargando…</p>
    {:else if view.items.length === 0}
      <EmptyState title="No tienes nada sin ver" text="Lo que guardes aparece aquí." />
    {:else}
      <ul class="cards" aria-label="Sin ver">
        {#each view.items as listed (listed.id)}
          <SavedCard
            kind={listed.kind}
            title={listed.title}
            source={listed.source}
            image={listed.thumbnail.src}
            initial={listed.title.charAt(0).toUpperCase()}
            seen={listed.read}
            important={listed.starred}
            status={listed.status}
            onopen={() => openItem(listed.id)}
            ontoggleseen={(seen) => toggleSeen(listed.id, seen)}
          />
        {/each}
      </ul>
    {/if}
  {:else if view.name === 'reading'}
    {@const detail = view.detail}
    {#if detail === undefined}
      <SubpageBar onback={openList} heading={false} />
      <p class="state" role="status"><Spinner />Cargando…</p>
    {:else if detail === null}
      <SubpageBar onback={openList} heading={false} />
      <EmptyState
        title="Este guardado ya no está"
        text="Puede que lo hayas borrado desde otro dispositivo."
      />
    {:else}
      <SubpageBar
        onback={openList}
        heading={false}
        link={{ label: 'Abrir original', href: detail.url }}
      />
      <div class="read">
        <div class="chips tags">
          <Chip>{KIND_LABELS[detail.kind]}</Chip>
          {#if detail.starred}<Chip icon="star" selected>Importante</Chip>{/if}
        </div>
        <h1 class="title">{detail.title}</h1>
        <p class="d">{detail.source}</p>
        {#if detail.summary}<p class="summary">{detail.summary}</p>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  :global(body) {
    width: 380px;
  }
  .popup {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 8px 20px 20px;
  }
  /* The list and the reading view run edge to edge under their own bar. */
  .popup.flush {
    padding: 0 0 16px;
  }
  .popup.flush > :global(:not(:first-child)) {
    margin-inline: 20px;
  }
  .popup.flush > .cards {
    margin-inline: 12px;
  }
  .popup.flush > .read {
    margin-inline: 0;
  }
  .hd-acts {
    display: flex;
    align-items: center;
  }
  .title {
    margin: 12px 0 4px;
    font-size: var(--fs-sheet-title);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .summary {
    margin-top: 12px;
    /* Plain text with the line breaks the link brought. */
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .read {
    max-height: 420px;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 20px;
  }
  .tags {
    margin-top: 4px;
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--gap-list);
    max-height: 440px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .hd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-right: -12px;
  }
  .word {
    font: 600 var(--fs-word) var(--font-serif);
    letter-spacing: -0.01em;
  }
  p {
    margin: 0;
  }
  .lead,
  .switch,
  .hint {
    color: var(--muted);
    font-size: var(--fs-help);
  }
  .link {
    min-height: 44px;
    padding: 0 4px;
    border: 0;
    background: transparent;
    color: var(--accent-text);
    font-size: inherit;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .item {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .tx {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .state {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: var(--fs-label);
    font-weight: 700;
  }
  .ok {
    color: var(--ink);
  }
  .err {
    color: var(--danger);
  }
  .t {
    font-size: var(--fs-card-title);
    font-weight: 700;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .d {
    color: var(--muted);
    font-size: var(--fs-meta);
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .h {
    margin: 0;
    color: var(--muted);
    font: 700 var(--fs-help) var(--font-sans);
    letter-spacing: 0;
  }
  .sub {
    margin-top: 8px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-chip);
  }
  .acts {
    display: flex;
    gap: 10px;
  }
  .acts > :global(*) {
    flex: 1;
  }
  .open {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    padding: 0 16px;
    border: 1.5px solid var(--board);
    border-radius: var(--radius-control);
    color: var(--ink);
    font-size: var(--fs-button);
    font-weight: 700;
    text-decoration: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .open:hover,
    .link:hover {
      background: var(--shelf);
    }
  }
</style>
