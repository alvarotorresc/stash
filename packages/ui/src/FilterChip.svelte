<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './icons/Icon.svelte';
  import type { IconName } from './icons/icons';

  interface Props extends HTMLButtonAttributes {
    label: string;
    /** How many items match; shown after the label. */
    count?: number;
    /** On: filled with ink. Toggles and the chosen option of a selector. */
    pressed?: boolean;
    /** Icon before the label. The star keeps its amber until the chip is on. */
    leading?: IconName;
    /** Icon after the label, for example a chevron on a menu button. */
    trailing?: IconName;
    /** Dashed outline: the "new" option of a selector. */
    dashed?: boolean;
  }

  let {
    label,
    count,
    pressed = false,
    leading,
    trailing,
    dashed = false,
    type = 'button',
    class: className = '',
    ...rest
  }: Props = $props();
</script>

<button
  {type}
  class="chip {className}"
  class:dashed
  class:on={pressed}
  aria-pressed={pressed}
  aria-label={count === undefined ? undefined : `${label}, ${count}`}
  {...rest}
>
  {#if leading}
    <span class="lead" class:star={leading === 'star'}>
      <Icon name={leading} size={18} filled={leading === 'star'} />
    </span>
  {/if}
  {label}
  {#if count !== undefined}<span class="n">{count}</span>{/if}
  {#if trailing}<Icon name={trailing} size={18} />{/if}
</button>

<style>
  .chip {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0 14px;
    border: 1.5px solid transparent;
    border-radius: var(--radius-chip);
    background: var(--shelf);
    color: var(--ink);
    font-size: var(--fs-chip);
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition: transform var(--dur-press) var(--ease-out);
  }
  /* Visible height 40; the target reaches 48 with an invisible 4 px band. */
  .chip::after {
    content: '';
    position: absolute;
    inset: -4px -2px;
  }
  .chip:active:not(:disabled) {
    transform: scale(var(--press-scale));
  }
  .on {
    background: var(--accent);
    color: var(--on-accent);
  }
  .dashed {
    background: transparent;
    border: 1.5px dashed var(--board);
  }
  .n {
    font-size: 14px;
    font-weight: 400;
    color: var(--muted);
  }
  .on .n {
    color: inherit;
    opacity: 0.85;
  }
  .star {
    display: inline-flex;
    color: var(--important);
  }
  .on .star {
    color: inherit;
  }
  .chip:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  @media (hover: hover) and (pointer: fine) {
    .chip:hover:not(:disabled) {
      border-color: var(--accent);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .chip {
      transition: none;
    }
  }
</style>
