<script lang="ts" module>
  import type { IconName } from './icons/icons';

  /** The tabs the screens use today. */
  export type Tab = 'pending' | 'search' | 'categories';

  /** The tabs of the new navigation. */
  export type ShelfTab = 'inbox' | 'categories' | 'all';

  export interface BarTab<T extends string = Tab> {
    id: T;
    label: string;
    icon: IconName;
    /** Shown as a badge; 0 or undefined hides it. */
    count?: number;
    /** Said after the number to assistive technology. */
    countLabel?: string;
  }

  /** Bandeja, Categorías, Todo: the three tabs of the new navigation. */
  export const SHELF_TABS: BarTab<ShelfTab>[] = [
    { id: 'inbox', label: 'Bandeja', icon: 'inbox', countLabel: 'por colocar' },
    { id: 'categories', label: 'Categorías', icon: 'shelf' },
    { id: 'all', label: 'Todo', icon: 'all' },
  ];

  const CURRENT_TABS: BarTab<Tab>[] = [
    { id: 'pending', label: 'Pendientes', icon: 'inbox' },
    { id: 'search', label: 'Buscar', icon: 'search' },
    { id: 'categories', label: 'Categorías', icon: 'label' },
  ];
</script>

<script lang="ts" generics="T extends string = Tab">
  import Icon from './icons/Icon.svelte';

  interface Props {
    active: T;
    onnavigate: (tab: T) => void;
    /** The tabs, in order. Defaults to the ones the screens use today. */
    tabs?: BarTab<T>[];
  }

  // Without `tabs`, T is Tab, which is what CURRENT_TABS holds.
  let { active, onnavigate, tabs = CURRENT_TABS as unknown as BarTab<T>[] }: Props = $props();

  const badge = (count: number) => (count > 99 ? '99+' : String(count));
  const name = (tab: BarTab<T>) =>
    tab.count ? [tab.label, tab.count, tab.countLabel].filter(Boolean).join(' ') : undefined;
</script>

<nav class="bar" aria-label="Secciones">
  {#each tabs as tab (tab.id)}
    <button
      type="button"
      class:on={active === tab.id}
      aria-current={active === tab.id ? 'page' : undefined}
      aria-label={name(tab)}
      onclick={() => onnavigate(tab.id)}
    >
      <span class="ico">
        <Icon name={tab.icon} />
        {#if tab.count}
          <span class="badge" aria-hidden="true">{badge(tab.count)}</span>
        {/if}
      </span>
      {tab.label}
    </button>
  {/each}
</nav>

<style>
  .bar {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    min-height: 72px;
    padding: 0 8px max(8px, env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--line);
    background: var(--surface);
  }
  button {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 56px;
    margin-top: 4px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--muted);
    font-size: var(--fs-tab);
    font-weight: 700;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .ico {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 30px;
    border-radius: 10px;
    transition: transform var(--dur-press) var(--ease-out);
  }
  button:active .ico {
    transform: scale(0.95);
  }
  .on {
    color: var(--ink);
  }
  .on .ico {
    background: var(--accent);
    color: var(--on-accent);
  }
  .badge {
    position: absolute;
    top: -4px;
    right: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 10px;
    background: var(--unseen);
    color: var(--on-unseen);
    font-size: 12px;
    font-weight: 700;
  }
  @media (prefers-reduced-motion: reduce) {
    .ico {
      transition: none;
    }
  }
</style>
