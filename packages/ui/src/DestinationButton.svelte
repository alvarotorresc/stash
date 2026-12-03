<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './icons/Icon.svelte';
  import type { IconName } from './icons/icons';

  interface Props extends HTMLButtonAttributes {
    /** Where it goes, for example a subcategory. */
    label: string;
    /** Smaller second line, for example the category. */
    hint?: string;
    /** "Other…": dashed and without fill, in one row with an optional icon. */
    other?: boolean;
    icon?: IconName;
  }

  let {
    label,
    hint,
    other = false,
    icon,
    type = 'button',
    class: className = '',
    ...rest
  }: Props = $props();
</script>

<button {type} class="dest {className}" class:other {...rest}>
  {#if icon}<Icon name={icon} size={18} />{/if}
  <span class="label">{label}</span>
  {#if hint}<small>{hint}</small>{/if}
</button>

<style>
  .dest {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    min-height: 60px;
    padding: 8px 14px;
    border: 1.5px solid var(--accent);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition: transform var(--dur-press) var(--ease-out);
  }
  .dest:active {
    transform: scale(var(--press-scale));
    background: var(--shelf);
  }
  .other {
    flex-direction: row;
    align-items: center;
    gap: 8px;
    border-style: dashed;
    border-color: var(--board);
    background: transparent;
  }
  .label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  small {
    font-size: var(--fs-origin);
    font-weight: 400;
    line-height: 1.2;
    color: var(--muted);
  }
  @media (hover: hover) and (pointer: fine) {
    .dest:hover {
      background: var(--board);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dest {
      transition: none;
    }
  }
</style>
