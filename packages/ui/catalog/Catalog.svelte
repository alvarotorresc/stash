<script lang="ts">
  import {
    BottomBar,
    Button,
    EmptyState,
    InlineNotice,
    PasswordField,
    PasswordMeter,
    RecoveryCodeScreen,
    SubpageBar,
    TextField,
    UndoToast,
    type PasswordStrength,
    type Tab,
    type UndoToastData,
  } from '../src/index';
  import System from './System.svelte';

  // Review page only. Every text and number here is sample content.
  type Theme = 'system' | 'light' | 'dark';
  const themes: { id: Theme; label: string }[] = [
    { id: 'system', label: 'Sistema' },
    { id: 'light', label: 'Claro' },
    { id: 'dark', label: 'Oscuro' },
  ];
  const initial = new URLSearchParams(location.search).get('theme');
  let theme = $state<Theme>(initial === 'light' || initial === 'dark' ? initial : 'system');

  $effect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
  });

  const noop = () => {};

  let tab = $state<Tab>('pending');

  // Undo toast.
  let toast = $state<UndoToastData | null>(null);
  let toastSeq = 0;
  const showToast = (message: string) => (toast = { id: ++toastSeq, message });

  // Password: a stand-in for the real strength check, which lives outside the kit.
  let password = $state('');
  const strength = $derived<PasswordStrength | null>(
    password === ''
      ? null
      : ['contraseña', '1234567890', 'qwertyuiop'].includes(password.toLowerCase())
        ? { level: 1, blocked: true, message: 'Es muy común. Elige otra.' }
        : password.length < 10
          ? { level: 1, blocked: false, message: 'Mínimo 10 caracteres.' }
          : {
              level: password.length >= 16 ? 4 : 3,
              blocked: false,
              message: 'Vale.',
            },
  );

  let copied = $state(false);
</script>

<header class="top">
  <h1>Stash UI kit</h1>
  <div class="theme" role="group" aria-label="Tema">
    {#each themes as option (option.id)}
      <button type="button" aria-pressed={theme === option.id} onclick={() => (theme = option.id)}>
        {option.label}
      </button>
    {/each}
  </div>
  <p class="intro">Catálogo para revisar los componentes. Los textos y números son de ejemplo.</p>
</header>

<main>
  <System />

  <section aria-labelledby="s-states">
    <h2 class="sec" id="s-states">Estados</h2>
    <div class="frame">
      <EmptyState
        title="Lo tienes todo leído"
        text="Comparte un enlace a Stash desde cualquier app del móvil, o guarda una página con la extensión del navegador."
      />
      <div class="spacer"></div>
    </div>
    <div class="stack">
      <InlineNotice icon="cloud_off" title="Sin conexión">
        Puedes leer lo ya descargado. Para colocar o marcar hace falta red.
      </InlineNotice>
      <InlineNotice icon="link_off" title="X no ha dejado leer este post">
        Tienes la vista previa y el enlace. Lo guardado no se pierde.
      </InlineNotice>
    </div>
  </section>

  <section aria-labelledby="s-controls">
    <h2 class="sec" id="s-controls">Botones y campos</h2>
    <div class="stack">
      <div class="row">
        <Button>Cancelar</Button>
        <Button variant="primary">Marcar visto</Button>
      </div>
      <div class="row">
        <Button variant="danger">Borrar</Button>
        <Button unavailable>No disponible</Button>
      </div>
      <TextField label="Email" type="email" autocomplete="username" value="maria@ejemplo.com" />
      <PasswordField
        label="Contraseña"
        autocomplete="new-password"
        bind:value={password}
        aria-describedby="pw-meter"
      />
      <PasswordMeter {strength} id="pw-meter" />
      <TextField
        label="Código de recuperación"
        mono
        autocapitalize="characters"
        autocorrect="off"
        spellcheck="false"
        value="K7QF 2M9X WD4R 8H"
      />
      <TextField
        label="Buscar"
        type="search"
        enterkeyhint="search"
        error="Escribe algo para buscar"
      />
    </div>
  </section>

  <section aria-labelledby="s-account">
    <h2 class="sec" id="s-account">Cuenta</h2>
    <div class="frame">
      <RecoveryCodeScreen
        code="K7QF2M9XWD4R8HTNC3PV6YJBQ2ZE"
        {copied}
        oncopy={() => (copied = true)}
        ondownload={noop}
        oncontinue={() => showToast('Continuar pulsado')}
      />
    </div>
  </section>

  <section aria-labelledby="s-nav">
    <h2 class="sec" id="s-nav">Navegación</h2>
    <div class="frame">
      <SubpageBar title="Ajustes" onback={noop} />
      <div class="spacer"></div>
      <BottomBar active={tab} onnavigate={(next) => (tab = next)} />
    </div>
    <div class="row">
      <Button onclick={() => showToast('Marcado como visto')}>Aviso de deshacer</Button>
    </div>
  </section>
</main>

<UndoToast
  {toast}
  onundo={() => (toast = null)}
  onexpire={(id) => {
    if (toast?.id === id) toast = null;
  }}
/>

<style>
  .top {
    padding: calc(16px + env(safe-area-inset-top, 0px)) 16px 8px;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-display);
    letter-spacing: -0.025em;
  }
  .intro {
    margin: 8px 0 0;
    color: var(--muted);
    font-size: var(--fs-help);
  }
  .theme {
    display: inline-grid;
    grid-template-columns: repeat(3, auto);
    margin-top: 12px;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
  }
  .theme button {
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-left: 1px solid var(--line-strong);
    background: transparent;
    color: var(--ink);
    cursor: pointer;
  }
  .theme button:first-child {
    border-left: 0;
  }
  .theme button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 700;
  }
  main {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 480px;
    padding-bottom: 140px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .sec {
    margin: 24px 16px 0;
    padding-top: 16px;
    border-top: 1px solid var(--line);
    font-size: 20px;
  }
  .row,
  .stack {
    padding: 0 16px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .row :global(.btn) {
    flex: 1;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .frame {
    display: flex;
    flex-direction: column;
    margin: 0 8px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: var(--bg);
  }
  .spacer {
    flex: 1;
    min-height: 16px;
  }
</style>
