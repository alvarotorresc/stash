<script lang="ts">
  import Icon from './icons/Icon.svelte';

  export interface ShelfSubcategory {
    id: string;
    name: string;
    /** Saved items in it. */
    count: number;
    /** Items not seen yet; 0 hides the tappable counter. */
    unseen: number;
  }

  interface Props {
    name: string;
    /** Saved items in the category, subcategories included. */
    count: number;
    unseen: number;
    /** Thumbnail URLs for the cover mosaic; the first four are drawn. */
    covers?: string[];
    subcategories?: ShelfSubcategory[];
    /** Opens the category with everything in it. */
    onopen: () => void;
    /** Opens a subcategory with everything in it. */
    onopensub?: (id: string) => void;
    /** Opens a subcategory already filtered to what is not seen yet. */
    onopenunseen?: (id: string) => void;
  }

  let {
    name,
    count,
    unseen,
    covers = [],
    subcategories = [],
    onopen,
    onopensub,
    onopenunseen,
  }: Props = $props();

  const shown = $derived(covers.slice(0, 4));
  const saved = (n: number) => `${n} ${n === 1 ? 'guardado' : 'guardados'}`;
</script>

<section class="shelf" aria-label={name}>
  <button type="button" class="head" onclick={onopen}>
    <span class="cover c{shown.length}" aria-hidden="true">
      {#each shown as src, index (index)}
        <img {src} alt="" />
      {:else}
        <span class="empty"><Icon name="shelf" /></span>
      {/each}
    </span>
    <span class="tx">
      <span class="name">{name}</span>
      <span class="line">{saved(count)}</span>
      {#if unseen > 0}
        <span class="line fresh">{unseen} sin ver</span>
      {:else}
        <span class="line ok"><Icon name="check" size={18} />Todo visto</span>
      {/if}
    </span>
    <span class="go" aria-hidden="true"><Icon name="chevron_right" /></span>
  </button>
  {#if subcategories.length > 0}
    <div class="chips" role="list" aria-label="Subcategorías de {name}">
      {#each subcategories as sub (sub.id)}
        <span class="sc" role="listitem">
          <button
            type="button"
            class="sc-n"
            aria-label="{sub.name}: {saved(sub.count)}"
            onclick={() => onopensub?.(sub.id)}
          >
            {sub.name}<span class="n">{sub.count}</span>
          </button>
          {#if sub.unseen > 0}
            <button
              type="button"
              class="sc-u"
              aria-label="{sub.name}: {sub.unseen} sin ver. Abrir solo los no vistos"
              onclick={() => onopenunseen?.(sub.id)}
            >
              <i class="dot" aria-hidden="true"></i>{sub.unseen}
            </button>
          {/if}
        </span>
      {/each}
    </div>
  {/if}
</section>

<style>
  .shelf {
    padding: 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-bottom: 4px solid var(--board);
    border-radius: var(--radius-block);
    color: var(--ink);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius-chip);
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }
  .cover {
    display: grid;
    flex: none;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 2px;
    width: 92px;
    height: 92px;
    overflow: hidden;
    border-radius: 10px;
    background: var(--surface);
  }
  .cover img,
  .empty {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: var(--shelf);
  }
  .empty {
    display: flex;
    align-items: center;
    justify-content: center;
    grid-column: 1 / -1;
    grid-row: 1 / -1;
    color: var(--muted);
  }
  .c1 img {
    grid-column: 1 / -1;
    grid-row: 1 / -1;
  }
  .c2 img {
    grid-row: 1 / -1;
  }
  .c3 img:first-child {
    grid-row: span 2;
  }
  .tx {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font: 600 var(--fs-shelf) / 1.1 var(--font-serif);
    letter-spacing: -0.01em;
  }
  .line {
    margin-top: 2px;
    font-size: var(--fs-desc);
    color: var(--muted);
  }
  .fresh,
  .ok {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .fresh {
    color: var(--ink);
    font-weight: 700;
  }
  .fresh::before {
    content: '';
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--unseen);
  }
  .go {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--target);
    height: var(--target);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-chip);
    padding: 12px 0 0;
  }
  .sc {
    display: inline-flex;
    flex: none;
    max-width: 100%;
    overflow: hidden;
    border-radius: var(--radius-chip);
    background: var(--shelf);
  }
  .sc button {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font-size: var(--fs-chip);
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  /* 40 px visible, 48 px to touch. */
  .sc button::after {
    content: '';
    position: absolute;
    inset: -4px 0;
  }
  .sc .sc-n {
    padding: 0 12px 0 14px;
  }
  .n {
    margin-left: 6px;
    font-size: 14px;
    font-weight: 400;
    color: var(--muted);
  }
  .sc .sc-u {
    justify-content: center;
    min-width: 48px;
    padding: 0 12px;
    background: var(--mark);
    border-left: 1.5px solid var(--board);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--unseen);
  }
  .sc button:active {
    filter: brightness(0.92);
  }
  @media (hover: hover) and (pointer: fine) {
    .sc button:hover {
      filter: brightness(0.95);
    }
  }
</style>
