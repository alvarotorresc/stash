<script lang="ts">
  import { DestinationButton, EmptyState, ScreenTitle } from '@stash/ui';
  import ItemCard from '../components/ItemCard.svelte';
  import LoadGate from '../components/LoadGate.svelte';
  import { useApp } from '../lib/app.svelte';
  import { inbox } from '../lib/views';
  import TabLayout from './TabLayout.svelte';

  const app = useApp();
  const items = $derived(inbox(app.items));
</script>

<TabLayout active="inbox">
  <ScreenTitle
    title="Bandeja"
    subtitle={app.loading ? 'Cargando…' : `${items.length} por colocar`}
  />
  <LoadGate>
    {#if items.length === 0}
      <EmptyState title="Bandeja vacía" text="Lo que compartas sin categoría aparece aquí." />
    {:else}
      <ul class="cards" aria-label="Por colocar">
        {#each items as item (item.id)}
          <li>
            <ItemCard {item}>
              {#snippet footer()}
                <DestinationButton
                  label="Colocar"
                  other
                  onclick={() => app.openSheet({ variant: 'place', itemId: item.id })}
                />
              {/snippet}
            </ItemCard>
          </li>
        {/each}
      </ul>
    {/if}
  </LoadGate>
</TabLayout>

<style>
  .cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0 12px;
    list-style: none;
  }
</style>
