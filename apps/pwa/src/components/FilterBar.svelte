<script lang="ts">
  import { ChipRow, FilterChip } from '@stash/ui';
  import type { ItemType } from '../lib/service';

  export interface FilterState {
    read: 'all' | 'unread' | 'read';
    starred: boolean;
    type: ItemType | 'all';
  }

  interface Props {
    filter: FilterState;
  }

  let { filter = $bindable() }: Props = $props();

  const TYPES: { id: ItemType; label: string }[] = [
    { id: 'reel', label: 'Reel' },
    { id: 'video', label: 'Vídeo' },
    { id: 'post', label: 'Post' },
    { id: 'article', label: 'Artículo' },
  ];
</script>

<ChipRow label="Filtros" sticky>
  <FilterChip
    label="Sin ver"
    pressed={filter.read === 'unread'}
    onclick={() => (filter.read = filter.read === 'unread' ? 'all' : 'unread')}
  />
  <FilterChip
    label="Vistos"
    pressed={filter.read === 'read'}
    onclick={() => (filter.read = filter.read === 'read' ? 'all' : 'read')}
  />
  <FilterChip
    label="Importantes"
    leading="star"
    pressed={filter.starred}
    onclick={() => (filter.starred = !filter.starred)}
  />
  {#each TYPES as type (type.id)}
    <FilterChip
      label={type.label}
      pressed={filter.type === type.id}
      onclick={() => (filter.type = filter.type === type.id ? 'all' : type.id)}
    />
  {/each}
</ChipRow>
