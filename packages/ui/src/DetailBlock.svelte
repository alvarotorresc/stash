<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './icons/Icon.svelte';

  interface Props {
    /**
     * card: a free block (title, note, data). row: one 56 px line with a
     * label and, optionally, a value and an action.
     */
    variant?: 'card' | 'row';
    /** card: small caption above the content. row: the bold text. */
    label?: string;
    /** row: secondary text before the chevron, for example "Cambiar". */
    hint?: string;
    /** row: makes the whole line a button that goes somewhere. */
    onclick?: () => void;
    /** card: the content. row: what goes at the end, for example a switch. */
    children?: Snippet;
  }

  let { variant = 'card', label, hint, onclick, children }: Props = $props();
</script>

{#if variant === 'row'}
  {#if onclick}
    <button type="button" class="block row" {onclick}>
      <span class="strong">{label}</span>
      <span class="end">
        {#if hint}<small>{hint}</small>{/if}
        <Icon name="chevron_right" />
      </span>
    </button>
  {:else}
    <div class="block row">
      <span class="strong">{label}</span>
      <span class="end">
        {#if hint}<small>{hint}</small>{/if}
        {@render children?.()}
      </span>
    </div>
  {/if}
{:else}
  <div class="block card">
    {#if label}<span class="caption">{label}</span>{/if}
    {@render children?.()}
  </div>
{/if}

<style>
  .block {
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--ink);
  }
  .card {
    padding: 14px 16px 16px;
    border-radius: var(--radius-block);
  }
  .caption {
    display: block;
    margin-bottom: 6px;
    font-size: var(--fs-meta);
    font-weight: 700;
    color: var(--muted);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 0 16px;
    border-radius: var(--radius-control);
    text-align: left;
  }
  button.row {
    font: inherit;
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  button.row:active {
    transform: scale(var(--press-scale));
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
    font-size: var(--fs-desc);
    color: var(--muted);
  }
  @media (prefers-reduced-motion: reduce) {
    button.row {
      transition: none;
    }
  }
</style>
