<script lang="ts">
  import { SavedCard } from '@stash/ui';
  import { useApp } from '../../lib/app.svelte';
  import { SOURCE_LABELS, openOriginal, timeAgo, withoutTitle } from '../../lib/format';
  import type { Item } from '../../lib/service';

  interface Props {
    item: Item;
    variant?: 'list' | 'grid';
    /** Words to show in bold (the search). */
    highlight?: string;
  }

  let { item, variant = 'list', highlight = '' }: Props = $props();
  const app = useApp();
</script>

<SavedCard
  {variant}
  {highlight}
  kind={item.status === 'unreadable' ? 'link' : item.type}
  title={item.title}
  description={withoutTitle(item.description, item) || undefined}
  source={item.origin
    ? `${SOURCE_LABELS[item.source]}, ${item.origin}`
    : SOURCE_LABELS[item.source]}
  date={timeAgo(item.savedAt, Date.now())}
  image={item.thumbnail.src}
  initial={item.title.charAt(0).toUpperCase()}
  seen={item.read}
  important={item.starred}
  status={item.status}
  markUnavailable={!app.online}
  onopen={() => app.router.go({ name: 'item', id: item.id })}
  onopenoriginal={() => openOriginal(item.url)}
  ontoggleseen={(seen) => void (seen ? app.markRead(item.id) : app.markUnread(item.id))}
/>
