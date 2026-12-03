<script lang="ts">
  import { Button, Icon } from '@stash/ui';

  interface Props {
    art: 'category' | 'subcategory' | 'seen' | 'filters' | 'search' | 'none';
    title: string;
    text: string;
    action?: { label: string; onclick: () => void };
  }

  let { art, title, text, action }: Props = $props();
</script>

<div class="empty">
  {#if art === 'category'}
    <svg class="art" viewBox="0 0 132 90" aria-hidden="true">
      <path d="M30 78h72" stroke-width="4" />
      <path class="slot" d="M58 34h16v44H58z" />
    </svg>
  {:else if art === 'subcategory'}
    <svg class="art sm" viewBox="0 0 84 60" aria-hidden="true">
      <path d="M14 52h56" stroke-width="4" />
      <path class="slot" d="M34 14h16v38H34z" />
    </svg>
  {:else if art === 'seen'}
    <svg class="art" viewBox="0 0 132 90" aria-hidden="true">
      <path d="M14 78h104" stroke-width="4" />
      <path d="M26 28h16v50H26z" />
      <path d="M48 44h16v34H48z" />
      <path d="M70 36h16v42H70z" />
      <circle cx="108" cy="30" r="14" />
      <path d="M101 30.5l5 5 9-10" />
    </svg>
  {:else if art === 'filters'}
    <span class="ic"><Icon name="sliders" size={40} /></span>
  {:else if art === 'search'}
    <span class="ic"><Icon name="search" size={40} /></span>
  {/if}
  <h2>{title}</h2>
  <p>{text}</p>
  {#if action}
    <div class="action"><Button onclick={action.onclick}>{action.label}</Button></div>
  {/if}
</div>

<style>
  .empty {
    padding: 48px 32px 24px;
    text-align: center;
    color: var(--muted);
  }
  .art {
    display: block;
    width: 132px;
    margin: 0 auto 20px;
    overflow: visible;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: butt;
    stroke-linejoin: miter;
  }
  .art.sm {
    width: 84px;
    margin-bottom: 14px;
  }
  .slot {
    stroke-dasharray: 4 4;
  }
  .ic {
    display: flex;
    justify-content: center;
    margin-bottom: 16px;
  }
  h2 {
    margin: 0 0 6px;
    color: var(--ink);
    font: 600 24px / 1.2 var(--font-serif);
  }
  p {
    max-width: 28ch;
    margin: 0 auto;
  }
  .action {
    display: flex;
    justify-content: center;
    margin-top: 20px;
  }
</style>
