<script lang="ts">
  import { BottomSheet, Button, Chip, Icon, InlineNotice, Thumbnail } from '@stash/ui';
  import { useApp } from '../../lib/app.svelte';
  import type { SheetState } from '../../lib/app.svelte';
  import { attempt } from '../../lib/attempt';
  import { categoryTree, recentCategories } from '../../lib/views';
  import ToggleRow from '../detail/ToggleRow.svelte';

  let { sheet, open }: { sheet: SheetState; open: boolean } = $props();
  const app = useApp();

  const HOLD_MS = 240;

  const item = $derived(app.item(sheet.itemId));
  const queued = $derived(sheet.variant === 'queued');
  const tree = $derived(categoryTree(app.categories, app.items));
  const recent = $derived(recentCategories(app.categories, app.recent));

  // What the person changed. Anything left alone keeps what the item already has.
  let typed = $state<string | null>(null);
  let dest = $state<string | null | undefined>(undefined);
  let starred = $state<boolean | null>(null);
  let phase = $state<'idle' | 'saving' | 'done'>('idle');
  let error = $state<string | undefined>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const applied = { title: false, dest: false, star: false };

  const title = $derived(typed ?? item?.title ?? '');
  const chosen = $derived(dest === undefined ? (item?.categoryId ?? null) : dest);
  const chosenCategory = $derived(app.categories.find((entry) => entry.id === chosen));
  const topId = $derived(chosenCategory?.parentId ?? chosenCategory?.id ?? null);
  const subId = $derived(chosenCategory?.parentId ? chosenCategory.id : null);
  const subs = $derived(tree.find((node) => node.category.id === topId)?.subcategories ?? []);
  const star = $derived(starred ?? item?.starred ?? false);
  const busy = $derived(phase !== 'idle');

  $effect(() => () => clearTimeout(timer));

  function pickTop(id: string) {
    dest = topId === id && subId === null ? null : id;
  }

  function pickSub(id: string) {
    dest = subId === id ? topId : id;
  }

  function pickRecent(id: string) {
    dest = chosen === id ? null : id;
  }

  async function save() {
    if (!item || busy) return;
    phase = 'saving';
    error = undefined;
    const next = title.trim();
    // Only what was touched is sent; the title is sent only if it was typed.
    if (typed !== null && !applied.title) {
      const failure = await attempt(() =>
        app.service.setTitle(item.id, next === '' || next === item.title ? null : next),
      );
      if (failure) return fail(failure);
      applied.title = true;
    }
    if (dest !== undefined && dest !== item.categoryId && !applied.dest) {
      if (!(await app.place(item.id, dest))) return fail(app.failure ?? undefined);
      applied.dest = true;
    }
    if (starred !== null && starred !== item.starred && !applied.star) {
      if (!(await app.setStarred(item.id, starred))) return fail(app.failure ?? undefined);
      applied.star = true;
    }
    app.dismissFailure();
    phase = 'done';
    // The button shows "Guardado" for a moment before the sheet goes down.
    timer = setTimeout(() => app.closeSheet(), HOLD_MS);
  }

  function fail(message: string | undefined) {
    error = message ?? 'No se ha podido guardar. Vuelve a intentarlo.';
    phase = 'idle';
  }
</script>

{#if item}
  <BottomSheet
    {open}
    label="Guardar en Stash"
    title="Guardar en Stash"
    onclose={() => app.closeSheet()}
  >
    <div class="item">
      <Thumbnail
        src={item.thumbnail.src}
        tone={item.thumbnail.tone}
        icon={queued ? 'schedule' : item.type}
        size={56}
      />
      {#if queued}
        <p class="queued-title">{item.title}</p>
      {:else}
        <div class="field">
          <label for="share-title">Título, se puede cambiar</label>
          <input
            id="share-title"
            value={title}
            autocomplete="off"
            enterkeyhint="done"
            oninput={(event) => (typed = event.currentTarget.value)}
          />
        </div>
      {/if}
    </div>

    {#if sheet.duplicate}
      <p class="notice">Ya lo tenías guardado.</p>
    {/if}

    {#if queued}
      <div class="gap">
        <InlineNotice
          icon="cloud_off"
          title="Guardado sin conexión: se subirá cuando vuelva la red."
        >
          Se lee en cuanto haya red. Podrás ponerle título y categoría desde la Bandeja.
        </InlineNotice>
      </div>
      <div class="done">
        <Button variant="primary" block onclick={() => app.closeSheet()}>Vale</Button>
      </div>
    {:else}
      {#if recent.length > 0}
        <h3>Usadas hace poco</h3>
        <div class="chips">
          {#each recent as category (category.id)}
            <Chip selected={chosen === category.id} onclick={() => pickRecent(category.id)}>
              {app.categoryPath(category.id) ?? category.name}
            </Chip>
          {/each}
        </div>
      {/if}

      <h3>Categoría</h3>
      <div class="chips" role="group" aria-label="Categoría">
        {#each tree as node (node.category.id)}
          <Chip selected={topId === node.category.id} onclick={() => pickTop(node.category.id)}>
            {node.category.name}
          </Chip>
        {/each}
      </div>

      {#if subs.length > 0}
        <h3>Subcategoría</h3>
        <div class="chips" role="group" aria-label="Subcategoría">
          {#each subs as sub (sub.category.id)}
            <Chip selected={subId === sub.category.id} onclick={() => pickSub(sub.category.id)}>
              {sub.category.name}
            </Chip>
          {/each}
        </div>
      {/if}

      <div class="star">
        <ToggleRow
          label="Importante"
          icon="star"
          amber
          checked={star}
          onchange={(value) => (starred = value)}
        />
      </div>

      {#if error}<p class="alert" role="alert">{error}</p>{/if}
      <div class="done">
        <Button variant="primary" block disabled={phase === 'saving'} onclick={save} class="morph">
          <span class="label" class:out={phase === 'done'}>Guardar</span>
          <span class="label in" class:shown={phase === 'done'} aria-hidden={phase !== 'done'}>
            <Icon name="check" size={20} />Guardado
          </span>
        </Button>
      </div>
      <p class="small">Si guardas sin tocar nada, se queda en la Bandeja.</p>
    {/if}
  </BottomSheet>
{/if}

<style>
  .item {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    margin-top: 4px;
  }
  .field {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  label {
    font-size: var(--fs-meta);
    font-weight: 700;
    color: var(--muted);
  }
  input {
    min-height: var(--target);
    padding: 0 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-input);
  }
  input:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .queued-title {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
    font-weight: 600;
  }
  .notice {
    margin: 12px 0 0;
    color: var(--muted);
    font-size: var(--fs-help);
  }
  h3 {
    margin: 16px 0 8px;
    font-size: var(--fs-help);
    font-weight: 700;
    color: var(--muted);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-chip);
  }
  .star {
    margin-top: 12px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
  }
  .gap {
    margin-top: 16px;
  }
  .done {
    margin-top: 16px;
  }
  .alert {
    margin: 12px 0 0;
    color: var(--danger);
    font-size: var(--fs-help);
  }
  .small {
    margin: 10px 0 0;
    color: var(--muted);
    font-size: var(--fs-meta);
    text-align: center;
  }
  /* The two labels sit on top of each other and cross-fade; only opacity and transform move. */
  :global(.morph) {
    position: relative;
  }
  .label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition:
      opacity var(--dur-fast) var(--ease-out),
      transform var(--dur-fast) var(--ease-out);
  }
  .label.out {
    opacity: 0;
    transform: translateY(-6px);
  }
  .label.in {
    position: absolute;
    opacity: 0;
    transform: translateY(6px);
  }
  .label.in.shown {
    opacity: 1;
    transform: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .label.out,
    .label.in {
      transform: none;
    }
  }
</style>
