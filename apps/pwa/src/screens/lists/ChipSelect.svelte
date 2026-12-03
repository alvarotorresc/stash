<script lang="ts" generics="T extends string">
  import { Icon } from '@stash/ui';

  interface Props {
    /** What it filters, for example "Tipo". It names the native list. */
    label: string;
    value: T;
    /** The option that means no filter; the chip then shows the label. */
    neutral: T;
    options: { value: T; label: string }[];
    onchange: (value: T) => void;
  }

  let { label, value, neutral, options, onchange }: Props = $props();

  const active = $derived(value !== neutral);
  const shown = $derived(active ? (options.find((o) => o.value === value)?.label ?? label) : label);
</script>

<span class="cs" class:on={active}>
  <span class="face">{shown}<Icon name="keyboard_arrow_down" size={18} /></span>
  <!-- The native list stays on top, invisible, 4 px taller each side: 48 px to touch, the system picker on Android. -->
  <select aria-label={label} {value} onchange={(event) => onchange(event.currentTarget.value as T)}>
    {#each options as option (option.value)}
      <option value={option.value}>{option.label}</option>
    {/each}
  </select>
</span>

<style>
  .cs {
    position: relative;
    display: inline-flex;
    flex: none;
    height: 40px;
    align-items: center;
  }
  .face {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0 12px 0 14px;
    border-radius: var(--radius-chip);
    background: var(--shelf);
    color: var(--ink);
    font-size: var(--fs-chip);
    font-weight: 700;
    white-space: nowrap;
  }
  .on .face {
    background: var(--accent);
    color: var(--on-accent);
  }
  select {
    position: absolute;
    inset: -4px 0;
    width: 100%;
    height: calc(100% + 8px);
    opacity: 0;
    appearance: none;
    cursor: pointer;
    touch-action: manipulation;
  }
  .cs:has(select:focus-visible) .face {
    outline: 3px solid var(--unseen);
    outline-offset: 2px;
  }
</style>
