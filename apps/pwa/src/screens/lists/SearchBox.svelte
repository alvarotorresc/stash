<script lang="ts">
  import { IconButton, SearchField } from '@stash/ui';

  interface Props {
    value: string;
  }

  let { value = $bindable() }: Props = $props();
</script>

<div class="box">
  <SearchField label="Buscar en todo" placeholder="Buscar" bind:value />
  {#if value}
    <div class="clear">
      <IconButton icon="close" label="Borrar búsqueda" onclick={() => (value = '')} />
    </div>
  {/if}
</div>

<style>
  .box {
    position: relative;
    padding: 0 16px 8px;
  }
  .box :global(label) {
    padding-right: 44px;
  }
  .clear {
    position: absolute;
    top: 0;
    right: 16px;
  }
</style>
