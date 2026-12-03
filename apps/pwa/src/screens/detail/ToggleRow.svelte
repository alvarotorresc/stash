<script lang="ts">
  import { Icon, prefersReducedMotion, type IconName } from '@stash/ui';

  interface Props {
    label: string;
    icon: IconName;
    checked: boolean;
    /** The icon takes the amber of "important" instead of the ink. */
    amber?: boolean;
    disabled?: boolean;
    onchange: (checked: boolean) => void;
  }

  let { label, icon, checked, amber = false, disabled = false, onchange }: Props = $props();

  // A short pop of the icon when it turns on. Turning it off only changes colour.
  let popping = $state(false);

  function toggle() {
    const next = !checked;
    popping = next && !prefersReducedMotion();
    onchange(next);
  }
</script>

<button
  type="button"
  class="row"
  role="switch"
  aria-checked={checked}
  {disabled}
  onclick={toggle}
  onanimationend={() => (popping = false)}
>
  <span class="lead" class:amber class:popping>
    <Icon name={icon} size={22} filled={checked && icon === 'star'} />
  </span>
  <span class="label">{label}</span>
  <span class="track" class:on={checked} aria-hidden="true"><span class="knob"></span></span>
</button>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 56px;
    padding: 0 16px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .row:disabled {
    cursor: not-allowed;
    color: var(--muted);
  }
  .lead {
    display: inline-flex;
    color: var(--ink);
  }
  .amber {
    color: var(--important);
  }
  .row:disabled .lead {
    opacity: 0.6;
  }
  .label {
    flex: 1;
    min-width: 0;
  }
  .track {
    position: relative;
    flex: none;
    width: 52px;
    height: 32px;
    border: 1.5px solid var(--board);
    border-radius: var(--radius-chip);
    background: var(--shelf);
  }
  .track.on {
    border-color: var(--accent);
    background: var(--accent);
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 24px;
    border-radius: var(--radius-mark);
    background: var(--muted);
    transition: transform var(--dur-fast) var(--ease-out);
  }
  .on .knob {
    background: var(--on-accent);
    transform: translateX(20px);
  }
  .popping {
    animation: pop var(--dur-slow) var(--ease-pop);
  }
  @keyframes pop {
    0% {
      transform: scale(0.8);
    }
    60% {
      transform: scale(1.25);
    }
    100% {
      transform: scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .knob {
      transition: none;
    }
    .popping {
      animation: none;
    }
  }
</style>
