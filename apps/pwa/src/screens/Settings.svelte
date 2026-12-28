<script lang="ts">
  import {
    Button,
    Checkbox,
    Dialog,
    PasswordField,
    SettingsGroup,
    SettingsRow,
    SubpageBar,
  } from '@stash/ui';
  import { useApp } from '../lib/app.svelte';
  import { FIREFOX_EXTENSION_URL, canInstallFirefoxExtension } from '../lib/extension';
  import { getFeedbackSettings, setFeedbackSettings, unlockFeedback } from '../lib/feedback';
  import { shortDate } from '../lib/format';
  import { AccountError } from '../lib/service';
  import ChangePassword from './ChangePassword.svelte';

  const app = useApp();

  const feedbackSettings = getFeedbackSettings();
  let sounds = $state(feedbackSettings.sounds);
  let vibration = $state(feedbackSettings.vibration);

  function setSounds(on: boolean) {
    sounds = on;
    setFeedbackSettings({ sounds, vibration });
    // Switching sounds on is a tap, the moment the audio is allowed to start.
    if (on) unlockFeedback();
  }

  function setVibration(on: boolean) {
    vibration = on;
    setFeedbackSettings({ sounds, vibration });
  }

  let deleting = $state(false);
  let password = $state('');
  let error = $state<string | undefined>(undefined);
  let busy = $state(false);
  let exportFailed = $state(false);
  let changingPassword = $state(false);
  let passwordChanged = $state(false);

  const extensionAvailable = canInstallFirefoxExtension();

  /** Firefox opens its own install prompt for a signed .xpi; the page stays where it is. */
  function installExtension() {
    const link = document.createElement('a');
    link.href = FIREFOX_EXTENSION_URL;
    link.click();
  }

  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportAll() {
    exportFailed = false;
    try {
      download(await app.service.exportAll(), 'stash.json');
    } catch {
      exportFailed = true;
    }
  }

  // Saved items the previous version had discarded: hidden until the person deletes them.
  let discarded = $state(0);
  let clearing = $state(false);
  const what = $derived(
    discarded === 1 ? '1 guardado descartado' : `${discarded} guardados descartados`,
  );
  let clearBusy = $state(false);
  let clearFailed = $state(false);

  // Asked for when the screen opens and after each change: a sync can migrate or find more.
  $effect(() => {
    void app.items;
    void app.service.discardedCount().then((count) => (discarded = count));
  });

  async function exportDiscarded() {
    exportFailed = false;
    try {
      download(await app.service.exportDiscarded(), 'stash-descartados.json');
    } catch {
      exportFailed = true;
    }
  }

  function openClear() {
    clearFailed = false;
    clearing = true;
  }

  async function confirmClear() {
    if (clearBusy) return;
    clearBusy = true;
    clearFailed = false;
    try {
      await app.service.deleteDiscarded();
      discarded = await app.service.discardedCount();
      clearing = false;
    } catch {
      clearFailed = true;
    } finally {
      clearBusy = false;
    }
  }

  function openDelete() {
    password = '';
    error = undefined;
    deleting = true;
  }

  async function confirmDelete(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    if (!password) {
      error = 'Escribe tu contraseña para confirmar.';
      return;
    }
    busy = true;
    try {
      await app.service.deleteAccount(password);
      deleting = false;
      app.router.replace({ name: 'register' });
    } catch (failure) {
      error =
        failure instanceof AccountError && failure.code === 'wrong-password'
          ? 'La contraseña no es correcta.'
          : 'No se ha podido borrar la cuenta. Comprueba la conexión.';
    } finally {
      busy = false;
    }
  }
</script>

<SubpageBar title="Ajustes" onback={() => app.router.back()} />
<main class="content">
  <SettingsGroup title="Cuenta">
    <SettingsRow
      icon="lock"
      label={app.session?.email ?? ''}
      description={app.session
        ? `Este dispositivo te recuerda hasta el ${shortDate(app.session.rememberedUntil)}`
        : undefined}
    />
    <SettingsRow
      icon="edit"
      label="Cambiar contraseña"
      description="Pide la actual. Tus datos siguen igual."
      onclick={() => {
        passwordChanged = false;
        changingPassword = true;
      }}
    />
  </SettingsGroup>
  {#if passwordChanged}
    <p class="done" role="status">
      Contraseña cambiada. Los demás dispositivos tendrán que entrar.
    </p>
  {/if}

  <SettingsGroup title="Organizar">
    <SettingsRow
      icon="label"
      label="Categorías"
      count={app.categories.length}
      chevron
      onclick={() => app.router.replace({ name: 'categories' })}
    />
  </SettingsGroup>

  <SettingsGroup title="Sonido y vibración">
    <li class="switch">
      <Checkbox label="Sonidos" checked={sounds} onchange={setSounds} />
      <p>Un tono suave al guardar, colocar, deshacer, en los errores y al vaciar la Bandeja.</p>
    </li>
    <li class="switch">
      <Checkbox label="Vibración" checked={vibration} onchange={setVibration} />
      <p>Al guardar, borrar, deshacer, en los errores y al vaciar la Bandeja.</p>
    </li>
  </SettingsGroup>

  {#if extensionAvailable}
    <SettingsGroup title="Navegador">
      <SettingsRow
        icon="plus"
        label="Instalar la extensión"
        description="Guarda en Stash la página que tengas abierta en Firefox."
        onclick={installExtension}
      />
    </SettingsGroup>
  {/if}

  <SettingsGroup title="Tus datos">
    <SettingsRow
      icon="download"
      label="Exportar todo"
      description="Un archivo con tus guardados y categorías."
      onclick={exportAll}
    />
    <SettingsRow
      icon="logout"
      label="Cerrar sesión"
      description="Borra la copia local de este dispositivo."
      onclick={() => app.logout()}
    />
    <SettingsRow
      icon="delete"
      label="Borrar cuenta"
      description="Pide la contraseña. No se puede deshacer."
      onclick={openDelete}
    />
  </SettingsGroup>
  {#if discarded > 0}
    <SettingsGroup title="Versión anterior">
      <SettingsRow icon="inbox" label={`Tienes ${what} de la versión anterior.`} />
      <SettingsRow
        icon="download"
        label="Exportar"
        description="Un archivo solo con esos guardados."
        onclick={exportDiscarded}
      />
      <SettingsRow
        icon="delete"
        label="Borrar"
        description="Pide confirmación. No se puede deshacer."
        onclick={openClear}
      />
    </SettingsGroup>
  {/if}
  {#if exportFailed}
    <p class="error" role="alert">No se ha podido preparar el archivo. Vuelve a intentarlo.</p>
  {/if}

  <p class="foot">Stash · código abierto, AGPL-3.0</p>
</main>

<ChangePassword
  open={changingPassword}
  onclose={() => (changingPassword = false)}
  ondone={() => {
    changingPassword = false;
    passwordChanged = true;
  }}
/>

<Dialog open={clearing} title="Borrar descartados" onclose={() => (clearing = false)}>
  <div class="del">
    <p>
      Se borran {what} de la versión anterior, de este dispositivo y del servidor. No se puede deshacer.
    </p>
    {#if clearFailed}
      <p class="error" role="alert">No se han podido borrar. Comprueba la conexión.</p>
    {/if}
    <div class="acts">
      <Button onclick={() => (clearing = false)}>Cancelar</Button>
      <Button variant="danger" unavailable={clearBusy} onclick={confirmClear}>Borrar</Button>
    </div>
  </div>
</Dialog>

<Dialog open={deleting} title="Borrar la cuenta" onclose={() => (deleting = false)}>
  <form class="del" onsubmit={confirmDelete}>
    <p>
      Se borran tus guardados, categorías y etiquetas de este dispositivo y del servidor. No se
      puede deshacer.
    </p>
    <PasswordField
      label="Contraseña"
      autocomplete="current-password"
      bind:value={password}
      {error}
    />
    <div class="acts">
      <Button onclick={() => (deleting = false)}>Cancelar</Button>
      <Button type="submit" variant="danger" unavailable={busy}>Borrar cuenta</Button>
    </div>
  </form>
</Dialog>

<style>
  .content {
    flex: 1;
    min-height: 0;
    padding: 16px 0 24px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .foot,
  .done,
  .error {
    margin: 0 20px;
    color: var(--muted);
    font-size: var(--fs-meta);
  }
  .error,
  .done {
    margin-bottom: 16px;
  }
  .error {
    color: var(--danger);
  }
  .del {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .del p {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-help);
  }
  .del .error {
    margin: 0;
    color: var(--danger);
  }
  .acts {
    display: flex;
    gap: 10px;
  }
  .acts > :global(.btn) {
    flex: 1;
  }
  .switch {
    padding: 8px 0 12px;
  }
  .switch:not(:first-child) {
    border-top: 1px solid var(--line);
  }
  .switch p {
    margin: 0 0 0 36px;
    color: var(--muted);
    font-size: var(--fs-meta);
  }
</style>
