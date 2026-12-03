import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedback } from '../lib/feedback';
import { ChangeError } from '../lib/service';
import { renderApp } from '../test-utils';

vi.mock('../lib/feedback', async (original) => ({
  ...(await original<typeof import('../lib/feedback')>()),
  feedback: vi.fn(),
  unlockFeedback: vi.fn(),
}));

const shareAt = (url: string) => `?share=${encodeURIComponent(url)}#/`;
const SHEET = { name: 'Guardar en Stash' };
const saveButton = (sheet: HTMLElement) => within(sheet).getByRole('button', { name: /^Guardar/ });

beforeEach(() => {
  vi.mocked(feedback).mockClear();
  localStorage.clear();
});

describe('Save sheet from the share target', () => {
  it('should save the shared link and show the title Stash filled in', async () => {
    const { app } = await renderApp(shareAt('https://www.reddit.com/r/Madrid/comments/9xyz/belen'));

    const sheet = await screen.findByRole('dialog', SHEET);
    const field = within(sheet).getByLabelText('Título, se puede cambiar') as HTMLInputElement;
    const saved = app.items.find((item) => item.url.includes('9xyz'));
    expect(field.value).toBe(saved?.title);
    expect(location.search).toBe('');
    expect(saved?.origin).toBe('r/Madrid');
    expect(saved?.categoryId).toBeNull();
  });

  it('should leave it in the inbox when saved without touching anything', async () => {
    const { app, service } = await renderApp(shareAt('https://example.com/articulo'));
    const sheet = await screen.findByRole('dialog', SHEET);
    const calls = [
      vi.spyOn(service, 'setTitle'),
      vi.spyOn(service, 'place'),
      vi.spyOn(service, 'setStarred'),
    ];

    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(calls.map((call) => call.mock.calls.length)).toEqual([0, 0, 0]);
    expect(
      app.items.find((item) => item.url === 'https://example.com/articulo')?.categoryId,
    ).toBeNull();
    expect(screen.getByText('4 por colocar')).toBeTruthy();
  });

  it('should play the save feedback once and not again when saving the sheet', async () => {
    const { app } = await renderApp(shareAt('https://example.com/una-vez'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(vi.mocked(feedback).mock.calls.filter(([moment]) => moment === 'save')).toHaveLength(1);
  });

  it('should say a shared link was already saved and not create another', async () => {
    const { app } = await renderApp(shareAt('https://lacocinaordenada.es/organizar-la-despensa'));
    const before = app.items.length;

    const sheet = await screen.findByRole('dialog', SHEET);

    expect(within(sheet).getByText('Ya lo tenías guardado.')).toBeTruthy();
    expect(app.items).toHaveLength(before);
  });

  it('should save in a category', async () => {
    const { app } = await renderApp(shareAt('https://example.com/casa'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(within(sheet).getByRole('button', { name: 'Casa' }));
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url === 'https://example.com/casa')?.categoryId).toBe(
      'cat-casa',
    );
  });

  it('should save in a subcategory and offer it first the next time', async () => {
    const { app } = await renderApp(shareAt('https://example.com/postre'));
    const sheet = await screen.findByRole('dialog', SHEET);

    expect(within(sheet).queryByRole('group', { name: 'Subcategoría' })).toBeNull();
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Recetas' }));
    const subs = within(sheet).getByRole('group', { name: 'Subcategoría' });
    await fireEvent.click(within(subs).getByRole('button', { name: 'Postres' }));
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url === 'https://example.com/postre')?.categoryId).toBe(
      'sub-postres',
    );
    expect(app.recent[0]).toBe('sub-postres');
  });

  it('should drop the subcategory when it is pressed again and the category when that is', async () => {
    await renderApp(shareAt('https://example.com/quitar'));
    const sheet = await screen.findByRole('dialog', SHEET);
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Recetas' }));
    const postres = within(sheet).getByRole('button', { name: 'Postres' });

    await fireEvent.click(postres);
    expect(postres.getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(postres);
    expect(postres.getAttribute('aria-pressed')).toBe('false');
    expect(
      within(sheet).getByRole('button', { name: 'Recetas' }).getAttribute('aria-pressed'),
    ).toBe('true');
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Recetas' }));
    expect(within(sheet).queryByRole('group', { name: 'Subcategoría' })).toBeNull();
  });

  it('should pick a recently used destination in one tap', async () => {
    const { app } = await renderApp(shareAt('https://example.com/reciente'));
    const sheet = await screen.findByRole('dialog', SHEET);
    await app.place('item-flan', 'sub-pasta');

    await fireEvent.click(await within(sheet).findByRole('button', { name: 'Recetas › Pasta' }));
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url.endsWith('/reciente'))?.categoryId).toBe('sub-pasta');
  });

  it('should save as important', async () => {
    const { app } = await renderApp(shareAt('https://example.com/importante'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(within(sheet).getByRole('switch', { name: 'Importante' }));
    expect(app.items.find((item) => item.url.endsWith('/importante'))?.starred).toBe(false);
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url.endsWith('/importante'))?.starred).toBe(true);
  });

  it('should save the title that was typed, and send nothing when it is cleared back', async () => {
    const { app, service } = await renderApp(shareAt('https://example.com/titulo'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.input(within(sheet).getByLabelText('Título, se puede cambiar'), {
      target: { value: 'Mi título' },
    });
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url.endsWith('/titulo'))?.customTitle).toBe('Mi título');
    expect(service).toBeTruthy();
  });

  it('should go back to the extracted title when the field is left empty', async () => {
    const { app, service } = await renderApp(shareAt('https://example.com/vacio'));
    const set = vi.spyOn(service, 'setTitle');
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.input(within(sheet).getByLabelText('Título, se puede cambiar'), {
      target: { value: '  ' },
    });
    await fireEvent.click(saveButton(sheet));

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(set).toHaveBeenCalledWith(expect.any(String), null);
  });

  it('should keep the sheet open and say why when something fails, and finish on retry', async () => {
    const { app, service } = await renderApp(shareAt('https://example.com/falla'));
    const sheet = await screen.findByRole('dialog', SHEET);
    vi.spyOn(service, 'place').mockRejectedValueOnce(new ChangeError('failed'));
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Casa' }));

    await fireEvent.click(saveButton(sheet));

    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/No se ha podido/);
    expect(app.sheet).not.toBeNull();
    await fireEvent.click(saveButton(sheet));
    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url.endsWith('/falla'))?.categoryId).toBe('cat-casa');
  });

  it('should close without saving changes with Escape', async () => {
    const { app } = await renderApp(shareAt('https://example.com/escape'));
    const sheet = await screen.findByRole('dialog', SHEET);
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Casa' }));

    await fireEvent.keyDown(sheet, { key: 'Escape' });

    await waitFor(() => expect(app.sheet).toBeNull());
    expect(app.items.find((item) => item.url.endsWith('/escape'))?.categoryId).toBeNull();
  });

  it('should show "Guardado" on the button before it closes', async () => {
    const { app } = await renderApp(shareAt('https://example.com/boton'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(saveButton(sheet));

    await waitFor(() =>
      expect(within(sheet).getByText('Guardado').getAttribute('aria-hidden')).toBe('false'),
    );
    await waitFor(() => expect(app.sheet).toBeNull());
  });

  it('should queue the link offline and say so, with nothing to change', async () => {
    const { app } = await renderApp(shareAt('https://example.com/sin-red'), { online: false });

    const sheet = await screen.findByRole('dialog', SHEET);

    expect(within(sheet).getByText(/Guardado sin conexión/)).toBeTruthy();
    expect(within(sheet).queryByLabelText('Título, se puede cambiar')).toBeNull();
    expect(within(sheet).queryByRole('switch')).toBeNull();
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Vale' }));
    await waitFor(() => expect(app.sheet).toBeNull());
  });

  it('should ignore a shared value that is not a web link', async () => {
    const { app } = await renderApp('?share=javascript%3Aalert(1)#/');

    expect(app.sheet).toBeNull();
    expect(location.search).toBe('');
  });

  it('should keep a link shared while signed out and save it after entering', async () => {
    const { app } = await renderApp(shareAt('https://example.com/despues'), { signedIn: false });

    expect(app.pendingShare).toBe('https://example.com/despues');
    await fireEvent.input(screen.getByLabelText('Email'), {
      target: { value: 'maria@ejemplo.com' },
    });
    await fireEvent.input(screen.getByLabelText('Contraseña'), {
      target: { value: 'calabaza-asada-2026' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('dialog', SHEET)).toBeTruthy();
  });

  it('should close the sheet with the system Back', async () => {
    const { app } = await renderApp(shareAt('https://example.com/atras'));
    await screen.findByRole('dialog', SHEET);

    history.back();

    await waitFor(() => expect(app.sheet).toBeNull());
  });

  it('should start from scratch each time it opens', async () => {
    const { app } = await renderApp(shareAt('https://example.com/primero'));
    const first = await screen.findByRole('dialog', SHEET);
    await fireEvent.click(within(first).getByRole('button', { name: 'Casa' }));
    await fireEvent.keyDown(first, { key: 'Escape' });
    await waitFor(() => expect(app.sheet).toBeNull());

    await app.saveShared('https://example.com/segundo');

    const second = await screen.findByRole('dialog', SHEET);
    expect(within(second).getByRole('button', { name: 'Casa' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });
});
