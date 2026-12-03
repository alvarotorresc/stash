<script lang="ts">
  import { Button, IconButton } from '@stash/ui';

  interface Props {
    /** Accessible name of the field, for example "Nueva categoría". */
    label: string;
    /** Names already taken among its siblings. */
    taken: string[];
    /** The error line when the name is taken. */
    duplicate: string;
    /** Needs a connection; false greys the button and keeps the reason on screen. */
    online: boolean;
    /** Returns false when it could not be created. */
    onsubmit: (name: string) => Promise<boolean>;
    oncancel?: () => void;
    /** Focus the field when it appears. */
    autofocus?: boolean;
  }

  let { label, taken, duplicate, online, onsubmit, oncancel, autofocus = false }: Props = $props();

  const uid = $props.id();
  let name = $state('');
  let input = $state<HTMLInputElement>();
  let error = $state<string | null>(null);

  $effect(() => {
    if (autofocus) input?.focus();
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !online) return;
    if (taken.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) {
      error = duplicate;
      return;
    }
    if (await onsubmit(trimmed)) name = '';
  }
</script>

<form class="add" onsubmit={submit}>
  <div class="line">
    <input
      bind:this={input}
      bind:value={name}
      aria-label={label}
      placeholder={label}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? `${uid}-error` : undefined}
      autocomplete="off"
      oninput={() => (error = null)}
      onkeydown={(event) => {
        if (event.key === 'Escape' && oncancel) {
          event.stopPropagation();
          oncancel();
        }
      }}
    />
    <Button type="submit" unavailable={!online}>Guardar</Button>
    {#if oncancel}<IconButton icon="close" label="Cancelar" onclick={oncancel} />{/if}
  </div>
  {#if error}<p id="{uid}-error" class="error">{error}</p>{/if}
</form>

<style>
  .add {
    padding: 8px 8px 8px 16px;
    background: var(--bg);
    border-top: 1px solid var(--line);
  }
  .line {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  input {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    padding: 0 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
  }
  input:focus-visible {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
    outline: none;
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .error {
    margin: 6px 0 0;
    color: var(--danger);
    font-size: var(--fs-help);
  }
</style>
