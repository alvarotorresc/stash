<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './icons/Icon.svelte';
  import type { IconName } from './icons/icons';

  interface Props extends HTMLButtonAttributes {
    children: Snippet;
    /**
     * primary: one per screen at most. danger: destructive, outlined.
     * danger-solid: the destructive action itself, in solid red.
     */
    variant?: 'primary' | 'secondary' | 'danger' | 'danger-solid';
    /**
     * Not available right now (for example, offline). Stays focusable and
     * readable, ignores presses; pair it with a line that says why.
     */
    unavailable?: boolean;
    icon?: IconName;
    /** Fill the width of the container. */
    block?: boolean;
  }

  let {
    children,
    variant = 'secondary',
    unavailable = false,
    icon,
    block = false,
    class: className = '',
    type = 'button',
    onclick,
    ...rest
  }: Props = $props();

  function handleClick(event: MouseEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
    if (unavailable) {
      event.preventDefault();
      return;
    }
    onclick?.(event);
  }
</script>

<button
  {type}
  class="btn {variant} {className}"
  class:unavailable
  class:block
  aria-disabled={unavailable ? 'true' : undefined}
  onclick={handleClick}
  {...rest}
>
  {#if icon}<Icon name={icon} size={20} />{/if}
  {@render children()}
</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 52px;
    padding: 0 20px;
    border: 1.5px solid transparent;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ink);
    font-size: var(--fs-button);
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .btn:active:not(.unavailable, :disabled) {
    transform: scale(var(--press-scale));
  }
  .block {
    width: 100%;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .secondary {
    border-color: var(--accent);
  }
  .danger {
    border-color: var(--danger);
    color: var(--danger);
  }
  .danger-solid {
    background: var(--danger);
    border-color: var(--danger);
    color: var(--on-danger);
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  /* No opacity: the text keeps its contrast; the dashed border says "not now". */
  .unavailable {
    background: transparent;
    border-color: var(--board);
    border-style: dashed;
    color: var(--muted);
    cursor: not-allowed;
  }
  @media (hover: hover) and (pointer: fine) {
    .secondary:not(.unavailable, :disabled):hover,
    .danger:not(.unavailable, :disabled):hover {
      background: var(--shelf);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .btn {
      transition: none;
    }
  }
</style>
