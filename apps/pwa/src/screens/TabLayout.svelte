<script lang="ts">
  import type { Snippet } from 'svelte';
  import { AppHeader, BottomBar, SHELF_TABS, type ShelfTab } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';

  interface Props {
    active: ShelfTab;
    children: Snippet;
  }

  let { active, children }: Props = $props();
  const app = useApp();

  const routes = {
    inbox: { name: 'inbox' },
    categories: { name: 'categories' },
    all: { name: 'all' },
  } as const;

  // Copies: the shared tab list is never changed.
  const tabs = $derived(
    SHELF_TABS.map((tab) => (tab.id === 'inbox' ? { ...tab, count: app.inboxCount } : { ...tab })),
  );
</script>

<AppHeader onsettings={() => app.router.go({ name: 'settings' })} />
<main class="content">
  {@render children()}
</main>
<BottomBar {active} {tabs} onnavigate={(tab) => app.router.replace(routes[tab])} />

<style>
  .content {
    flex: 1;
    min-height: 0;
    padding-bottom: 24px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
</style>
