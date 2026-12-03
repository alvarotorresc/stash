<script lang="ts">
  import { onMount } from 'svelte';
  import { IconButton, UndoToast } from '@stash/ui';
  import { provideApp, type AppState } from './lib/app.svelte';
  import OfflineNotice from './components/OfflineNotice.svelte';
  import { readSharedParam } from './share';
  import All from './screens/All.svelte';
  import Categories from './screens/Categories.svelte';
  import Category from './screens/Category.svelte';
  import Inbox from './screens/Inbox.svelte';
  import ItemDetail from './screens/ItemDetail.svelte';
  import Login from './screens/Login.svelte';
  import ManageCategories from './screens/ManageCategories.svelte';
  import Recover from './screens/Recover.svelte';
  import RecoveryCode from './screens/RecoveryCode.svelte';
  import Register from './screens/Register.svelte';
  import SaveFlow from './screens/SaveFlow.svelte';
  import Settings from './screens/Settings.svelte';

  interface Props {
    app: AppState;
  }

  let { app }: Props = $props();
  // The state object is created once by the caller and never replaced.
  // svelte-ignore state_referenced_locally
  provideApp(app);

  const route = $derived(app.router.route);
  const signedOutRoutes = ['login', 'register', 'recover'];

  onMount(() => {
    // A link from the Android share sheet: take it once, then clean the address
    // so a reload or Back does not save it again.
    const shared = readSharedParam(location.search);
    if (location.search) history.replaceState(history.state, '', `/${location.hash}`);
    void app.start().then(() => {
      if (shared) void app.saveShared(shared);
    });
  });

  $effect(() => {
    if (!app.ready || app.recoveryCode) return;
    if (!app.session && !signedOutRoutes.includes(route.name)) {
      app.router.replace({ name: 'login' });
    } else if (app.session && signedOutRoutes.includes(route.name)) {
      app.router.replace({ name: 'inbox' });
    }
  });
</script>

<div class="shell">
  {#if !app.ready}
    <!-- The session check is local and fast: nothing to show yet. -->
  {:else if app.recoveryCode}
    <RecoveryCode />
  {:else if !app.session}
    {#if route.name === 'register'}
      <Register />
    {:else if route.name === 'recover'}
      <Recover />
    {:else}
      <Login />
    {/if}
  {:else}
    <OfflineNotice />
    {#if route.name === 'item'}
      {#key route.id}<ItemDetail id={route.id} />{/key}
    {:else if route.name === 'category'}
      {#key `${route.id}/${route.subId ?? ''}/${route.unseen ?? false}`}
        <Category id={route.id} subId={route.subId} unseen={route.unseen} />
      {/key}
    {:else if route.name === 'categories'}
      <Categories />
    {:else if route.name === 'all'}
      <All />
    {:else if route.name === 'manage'}
      <ManageCategories />
    {:else if route.name === 'settings'}
      <Settings />
    {:else}
      <Inbox />
    {/if}
    <SaveFlow />
    {#if app.failure}
      <div class="failure" role="alert">
        <p>{app.failure}</p>
        <IconButton icon="close" label="Cerrar aviso" onclick={() => app.dismissFailure()} />
      </div>
    {/if}
    <UndoToast toast={app.toast} onundo={(id) => app.undo(id)} onexpire={(id) => app.expire(id)} />
  {/if}
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    max-width: 640px;
    margin: 0 auto;
    background: var(--bg);
  }
  .failure {
    position: fixed;
    right: 12px;
    bottom: calc(88px + env(safe-area-inset-bottom, 0px));
    left: 12px;
    z-index: 20;
    display: flex;
    gap: 8px;
    align-items: center;
    max-width: 616px;
    margin: 0 auto;
    padding: 4px 4px 4px 14px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-block);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-help);
  }
  .failure p {
    flex: 1;
    margin: 0;
  }
</style>
