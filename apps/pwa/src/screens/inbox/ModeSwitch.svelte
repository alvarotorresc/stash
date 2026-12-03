<script lang="ts">
  import { Icon } from '@stash/ui';

  export type InboxMode = 'list' | 'one';

  interface Props {
    value: InboxMode;
    onchange: (value: InboxMode) => void;
  }

  let { value, onchange }: Props = $props();

  const modes: { id: InboxMode; label: string; icon: 'all' | 'card' }[] = [
    { id: 'list', label: 'Lista', icon: 'all' },
    { id: 'one', label: 'De uno en uno', icon: 'card' },
  ];
</script>

<div class="seg" role="group" aria-label="Cómo verla">
  {#each modes as mode (mode.id)}
    <button
      type="button"
      aria-pressed={value === mode.id}
      onclick={() => value !== mode.id && onchange(mode.id)}
    >
      <Icon name={mode.icon} size={20} />{mode.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    gap: 0;
    margin: 0 12px;
    padding: 4px;
    border-radius: var(--radius-block);
    background: var(--shelf);
  }
  button {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    min-height: var(--target);
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ink);
    font: 700 var(--fs-chip) var(--font-sans);
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out);
  }
  button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--on-accent);
  }
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>
