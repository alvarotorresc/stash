<script lang="ts">
  import { Icon } from '@stash/ui';

  interface Props {
    /** The line before the unseen count: "28 guardados", "5 resultados de 76". */
    text: string;
    /** `null` leaves the count out. */
    unseen: number | null;
  }

  let { text, unseen }: Props = $props();
</script>

<p class="summary">
  <span>{text}</span>
  {#if unseen === null}
    <!-- nothing to say about the unseen -->
  {:else if unseen > 0}
    <span class="unseen"><i class="dot" aria-hidden="true"></i>{unseen} sin ver</span>
  {:else}
    <span class="done"><Icon name="check" size={16} />Todo visto</span>
  {/if}
</p>

<style>
  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 16px;
    margin: 0;
    padding: 0 16px 8px;
    color: var(--muted);
    font-size: 14px;
  }
  .unseen,
  .done {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ink);
    font-weight: 700;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--unseen);
  }
</style>
