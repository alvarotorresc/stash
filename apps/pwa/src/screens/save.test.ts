import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-utils';

const shareAt = (url: string) => `?share=${encodeURIComponent(url)}#/`;
const SHEET = { name: 'Colocar guardado' };

describe('Place sheet from the share target', () => {
  it('should save the shared link and offer to place it', async () => {
    const { app } = await renderApp(shareAt('https://www.reddit.com/r/Madrid/comments/9xyz/belen'));

    const sheet = await screen.findByRole('dialog', SHEET);
    expect(within(sheet).getByText('Guardado.')).toBeTruthy();
    expect(location.search).toBe('');
    const saved = app.items.find((item) => item.url.includes('9xyz'));
    expect(saved?.origin).toBe('r/Madrid');
    expect(saved?.categoryId).toBeNull();
  });

  it('should say a shared link was already saved and not create another', async () => {
    const { app } = await renderApp(shareAt('https://lacocinaordenada.es/organizar-la-despensa'));
    const before = app.items.length;

    const sheet = await screen.findByRole('dialog', SHEET);

    expect(within(sheet).getByText('Ya lo tenías guardado.')).toBeTruthy();
    expect(app.items).toHaveLength(before);
  });

  it('should place it in a category and leave the inbox', async () => {
    const { app } = await renderApp(shareAt('https://example.com/articulo'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(within(sheet).getByRole('button', { name: /^Casa/ }));

    await waitFor(() => expect(app.sheet).toBeNull());
    const saved = app.items.find((item) => item.url === 'https://example.com/articulo');
    expect(saved?.categoryId).toBe('cat-casa');
  });

  it('should place it in a subcategory and offer it first the next time', async () => {
    const { app } = await renderApp(shareAt('https://example.com/postre'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(within(sheet).getByRole('button', { name: /^Postres/ }));

    await waitFor(() => expect(app.sheet).toBeNull());
    const saved = app.items.find((item) => item.url === 'https://example.com/postre');
    expect(saved?.categoryId).toBe('sub-postres');
    expect(app.recent[0]).toBe('sub-postres');
  });

  it('should star it from the sheet without closing it', async () => {
    const { app } = await renderApp(shareAt('https://example.com/importante'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.click(within(sheet).getByRole('button', { name: 'Importante' }));

    await waitFor(() =>
      expect(app.items.find((item) => item.url.endsWith('/importante'))?.starred).toBe(true),
    );
    expect(app.sheet).not.toBeNull();
  });

  it('should leave it in the inbox when closed without touching anything', async () => {
    const { app } = await renderApp(shareAt('https://example.com/articulo'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.keyDown(sheet, { key: 'Escape' });

    await waitFor(() => expect(app.sheet).toBeNull());
    const saved = app.items.find((item) => item.url === 'https://example.com/articulo');
    expect(saved?.categoryId).toBeNull();
    expect(screen.getByText('4 por colocar')).toBeTruthy();
  });

  it('should create a category from the sheet and place the item in it', async () => {
    const { app } = await renderApp(shareAt('https://x.com/alguien/status/42'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.input(within(sheet).getByLabelText('Nueva categoría'), {
      target: { value: 'Lecturas' },
    });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Crear y colocar' }));

    await waitFor(() => {
      const saved = app.items.find((item) => item.url.includes('/status/42'));
      expect(app.categoryName(saved?.categoryId ?? null)).toBe('Lecturas');
    });
  });

  it('should create a subcategory from the sheet', async () => {
    const { app } = await renderApp(shareAt('https://example.com/sopa'));
    const sheet = await screen.findByRole('dialog', SHEET);

    await fireEvent.input(within(sheet).getByLabelText('Nueva categoría'), {
      target: { value: 'Sopas' },
    });
    await fireEvent.change(within(sheet).getByLabelText('Dentro de'), {
      target: { value: 'cat-recetas' },
    });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Crear y colocar' }));

    await waitFor(() => {
      const saved = app.items.find((item) => item.url.endsWith('/sopa'));
      expect(app.categoryPath(saved?.categoryId ?? null)).toBe('Recetas › Sopas');
    });
  });

  it('should queue the link offline and say so', async () => {
    await renderApp(shareAt('https://example.com/sin-red'), { online: false });

    const sheet = await screen.findByRole('dialog', SHEET);
    expect(within(sheet).getByText(/Guardado sin conexión/)).toBeTruthy();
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
});
