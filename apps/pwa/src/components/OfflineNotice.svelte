<script lang="ts">
  import { InlineNotice } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';

  /** Global notice: unfolds under the top of the shell and pushes the screen down. */
  const app = useApp();
  const offline = $derived(!app.online);
</script>

<div class="fold" class:open={offline} inert={!offline}>
  <div class="inner">
    <div class="notice">
      <InlineNotice icon="cloud_off" title="Sin conexión">
        Lo que guardes se subirá al volver.
      </InlineNotice>
    </div>
  </div>
</div>

<style>
  .fold {
    display: grid;
    flex: none;
    grid-template-rows: 0fr;
    opacity: 0;
    transition:
      grid-template-rows var(--dur-base) var(--ease-out),
      opacity var(--dur-base) var(--ease-out);
  }
  .fold.open {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .inner {
    min-height: 0;
    overflow: hidden;
  }
  .notice {
    padding: 8px 12px 4px;
  }
  @media (prefers-reduced-motion: reduce) {
    .fold {
      transition: opacity var(--dur-base) linear;
    }
  }
</style>
