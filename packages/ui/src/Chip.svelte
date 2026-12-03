<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './icons/Icon.svelte';
  import type { IconName } from './icons/icons';

  interface Props {
    children: Snippet;
    /** Active: soft green fill and accent border. */
    selected?: boolean;
    icon?: IconName;
    /** Without onclick the chip is plain text (for example, in the reading view). */
    onclick?: () => void;
  }

  let { children, selected = false, icon, onclick }: Props = $props();
</script>

{#if onclick}
  <button type="button" class="chip" class:on={selected} aria-pressed={selected} {onclick}>
    {#if icon}<Icon name={icon} size={18} />{/if}
    {@render children()}
  </button>
{:else}
  <span class="chip" class:on={selected}>
    {#if icon}<Icon name={icon} size={18} />{/if}
    {@render children()}
  </span>
{/if}

<style>
  .chip {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 14px;
    border: 1.5px solid transparent;
    border-radius: var(--radius-chip);
    background: var(--shelf);
    color: var(--ink);
    font-size: var(--fs-chip);
    font-weight: 700;
    white-space: nowrap;
    flex: none;
    user-select: none;
    -webkit-user-select: none;
  }
  button.chip {
    cursor: pointer;
    touch-action: manipulation;
    transition: transform var(--dur-press) var(--ease-out);
  }
  /* Visual height 40; the target grows to 48. */
  button.chip::before {
    content: '';
    position: absolute;
    inset: -4px 0;
  }
  button.chip:active {
    transform: scale(var(--press-scale));
  }
  .on {
    background: var(--accent);
    color: var(--on-accent);
  }
  @media (prefers-reduced-motion: reduce) {
    button.chip {
      transition: none;
    }
  }
</style>
