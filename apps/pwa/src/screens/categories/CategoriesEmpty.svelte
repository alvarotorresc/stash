<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    text: string;
    /** The way out: usually a button that creates the first category. */
    children?: Snippet;
  }

  let { title, text, children }: Props = $props();
</script>

<div class="empty">
  <!-- The shelf board with dashed gaps: the shelf exists and is waiting. -->
  <svg
    class="art"
    viewBox="0 0 132 96"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="butt"
    stroke-linejoin="miter"
    aria-hidden="true"
  >
    <path d="M14 78h104" stroke-width="4" />
    <path d="M26 28h16v50H26zM48 44h16v34H48zM70 36h16v42H70z" stroke-dasharray="4 4" />
  </svg>
  <h2>{title}</h2>
  <p>{text}</p>
  {#if children}<div class="way">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    padding: 48px 32px;
    color: var(--muted);
    text-align: center;
    animation: fade-in var(--dur-fast) var(--ease-out);
  }
  .art {
    display: block;
    width: 132px;
    margin: 0 auto 20px;
  }
  h2 {
    margin: 0 0 6px;
    color: var(--ink);
    font: 600 24px / 1.2 var(--font-serif);
  }
  p {
    max-width: 28ch;
    margin: 0 auto;
    font-size: var(--fs-title);
  }
  .way {
    margin-top: 20px;
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
</style>
