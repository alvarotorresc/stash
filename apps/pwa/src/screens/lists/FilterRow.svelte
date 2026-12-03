<script lang="ts" module>
  import type { ItemType } from '../../lib/service';

  /** `value` is the category id, or `category/subcategory` for a subcategory. */
  export interface CategoryOption {
    value: string;
    label: string;
    categoryId: string;
    subcategoryId?: string;
  }
</script>

<script lang="ts">
  import { ChipRow, FilterChip } from '@stash/ui';
  import ChipSelect from './ChipSelect.svelte';
  import type { ListFilter } from './filters';

  interface Props {
    filter: ListFilter;
    /** How many are unseen among what the other filters leave. */
    unseenCount: number;
    /** With options, the row also has the category selector (the full list). */
    categories?: CategoryOption[];
  }

  let { filter = $bindable(), unseenCount, categories }: Props = $props();

  const TYPES: { value: ItemType | 'all'; label: string }[] = [
    { value: 'all', label: 'Todos los tipos' },
    { value: 'reel', label: 'Reel' },
    { value: 'video', label: 'Vídeo' },
    { value: 'post', label: 'Post' },
    { value: 'article', label: 'Artículo' },
  ];

  const categoryValue = $derived(
    filter.subcategoryId
      ? `${filter.categoryId}/${filter.subcategoryId}`
      : (filter.categoryId ?? ''),
  );

  function chooseCategory(value: string) {
    const entry = categories?.find((option) => option.value === value);
    filter.categoryId = entry?.categoryId;
    filter.subcategoryId = entry?.subcategoryId;
  }
</script>

<ChipRow label="Filtros" sticky>
  <FilterChip
    label="No vistos"
    count={unseenCount}
    pressed={filter.unseen}
    onclick={() => (filter.unseen = !filter.unseen)}
  />
  <FilterChip
    label="Importantes"
    leading="star"
    pressed={filter.starred}
    onclick={() => (filter.starred = !filter.starred)}
  />
  <ChipSelect
    label="Tipo"
    value={filter.type}
    neutral="all"
    options={TYPES}
    onchange={(value) => (filter.type = value)}
  />
  {#if categories}
    <ChipSelect
      label="Categoría"
      value={categoryValue}
      neutral=""
      options={[{ value: '', label: 'Todas las categorías' }, ...categories]}
      onchange={chooseCategory}
    />
  {/if}
</ChipRow>
