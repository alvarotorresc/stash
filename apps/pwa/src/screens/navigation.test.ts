import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedback } from '../lib/feedback';
import { renderApp } from '../test-utils';

vi.mock('../lib/feedback', async (original) => ({
  ...(await original<typeof import('../lib/feedback')>()),
  feedback: vi.fn(),
  unlockFeedback: vi.fn(),
}));

const played = () => vi.mocked(feedback).mock.calls;

beforeEach(() => {
  vi.mocked(feedback).mockClear();
});

describe('Navigation', () => {
  it('should open on the inbox, with the count on its tab and Settings in the header', async () => {
    const { app } = await renderApp('#/');

    expect(screen.getByRole('heading', { level: 1, name: 'Bandeja' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bandeja 3 por colocar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Categorías' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Todo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Buscar|Pendientes/ })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: /Ajustes/ }));
    expect(app.router.route.name).toBe('settings');
  });

  it('should move between the three tabs', async () => {
    const { app } = await renderApp('#/');

    await fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Categorías' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Todo' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Todo' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /^Bandeja/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bandeja' })).toBeTruthy();
    expect(app.router.route).toEqual({ name: 'inbox' });
  });

  it.each([['#/buscar'], ['#/leer/x'], ['#/pendientes']])(
    'should send the old address %s to the inbox',
    async (hash) => {
      await renderApp(hash);
      expect(screen.getByRole('heading', { level: 1, name: 'Bandeja' })).toBeTruthy();
    },
  );
});

describe('Inbox', () => {
  it('should list what has no category, the most recent first, with the queued one', async () => {
    await renderApp('#/');

    const list = screen.getByRole('list', { name: 'Por colocar' });
    const titles = within(list)
      .getAllByRole('heading')
      .map((heading) => heading.textContent?.trim());
    expect(titles).toEqual([
      expect.stringContaining('mercadillos_de_navidad'),
      'Vía Verde del Aceite: tramo de Jaén a Alcaudete en bici',
      'Flan de huevo en cinco minutos, sin horno',
    ]);
    expect(screen.getByText('3 por colocar')).toBeTruthy();
  });

  it('should place an item from the sheet, leave the inbox and play the feedback', async () => {
    const { app } = await renderApp('#/');
    const card = screen.getByText('Flan de huevo en cinco minutos, sin horno').closest('li');

    await fireEvent.click(within(card as HTMLElement).getByRole('button', { name: 'Colocar' }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Postres/ }));

    await waitFor(() => expect(app.item('item-flan')?.categoryId).toBe('sub-postres'));
    const list = screen.getByRole('list', { name: 'Por colocar' });
    expect(within(list).queryByText('Flan de huevo en cinco minutos, sin horno')).toBeNull();
    await waitFor(() => expect(played()).toEqual([['place', { step: 0 }]]));
  });

  it('should raise the step on quick placements and flourish when the inbox is empty', async () => {
    const { app } = await renderApp('#/');

    for (const id of ['item-flan', 'item-via-verde', 'item-cola']) {
      expect(await app.place(id, 'cat-casa')).toBe(true);
    }

    expect(played()).toEqual([
      ['place', { step: 0 }],
      ['place', { step: 1 }],
      ['place', { step: 2 }],
      ['inboxEmpty'],
    ]);
    expect(await screen.findByText('Bandeja vacía')).toBeTruthy();
  });

  it('should not play anything when placing fails or returns to the inbox', async () => {
    const { app } = await renderApp('#/', { online: false });

    expect(await app.place('item-flan', 'cat-casa')).toBe(false);
    expect(played()).toEqual([]);
  });

  it('should mark an item seen with one tap and undo it', async () => {
    const { app } = await renderApp('#/todo');
    const card = screen.getByText('Cómo organizar la despensa para no tirar comida').closest('li');

    await fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /visto/i }));

    await waitFor(() => expect(app.item('item-despensa')?.read).toBe(true));
    await fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-despensa')?.read).toBe(false));
  });
});

describe('Categories', () => {
  it('should show every category with its counts and its subcategories', async () => {
    await renderApp('#/categorias');

    expect(screen.getByText('8 guardados en 5 categorías · 6 sin ver')).toBeTruthy();
    // Recetas: calabaza (category) + tarta (Postres) + carbonara (Pasta, seen) + pan (seen).
    expect(screen.getAllByText(/4 guardados/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Postres: 1 guardado' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pasta: 1 guardado' })).toBeTruthy();
  });

  it('should open a subcategory with everything in it', async () => {
    const { app } = await renderApp('#/categorias');

    await fireEvent.click(screen.getByRole('button', { name: 'Postres: 1 guardado' }));
    expect(app.router.route).toEqual({ name: 'category', id: 'cat-recetas', subId: 'sub-postres' });
  });

  it('should open the unseen counter of a subcategory already filtered', async () => {
    const { app } = await renderApp('#/categorias');

    await fireEvent.click(screen.getByRole('button', { name: /Postres: 1 sin ver/ }));

    expect(app.router.route).toEqual({
      name: 'category',
      id: 'cat-recetas',
      subId: 'sub-postres',
      unseen: true,
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Recetas' })).toBeTruthy();
    expect(screen.getByText('Tarta de queso al horno sin base')).toBeTruthy();
    expect(screen.queryByText('Crema de calabaza asada con comino y yogur')).toBeNull();
    expect(screen.getByRole('button', { name: /No vistos/, pressed: true })).toBeTruthy();
  });

  it('should go to Manage categories from Edit', async () => {
    const { app } = await renderApp('#/categorias');

    await fireEvent.click(screen.getByRole('button', { name: 'Editar' }));

    expect(app.router.route.name).toBe('manage');
  });
});

describe('Category', () => {
  it('should list the items of a category and of its subcategories, important first', async () => {
    await renderApp('#/categoria/cat-recetas');

    const titles = within(screen.getByRole('list', { name: 'Guardados' }))
      .getAllByRole('heading')
      .map((heading) => heading.textContent?.trim());
    expect(titles[0]).toBe('Tarta de queso al horno sin base');
    expect(titles).toHaveLength(4);
  });

  it('should narrow to a subcategory with its chip and back to all', async () => {
    await renderApp('#/categoria/cat-recetas');

    await fireEvent.click(screen.getByRole('button', { name: /^Pasta/ }));
    expect(screen.getByText('Carbonara sin nata en diez minutos')).toBeTruthy();
    expect(screen.queryByText('Tarta de queso al horno sin base')).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: /^Todas/ }));
    expect(screen.getByText('Tarta de queso al horno sin base')).toBeTruthy();
  });

  it('should filter by the unseen, importance and type, and offer to clear them', async () => {
    await renderApp('#/categoria/cat-recetas');

    await fireEvent.click(screen.getByRole('button', { name: /^No vistos/ }));
    expect(screen.queryByText('Pan de masa madre sin amasar, paso a paso')).toBeNull();
    expect(screen.getByText('Tarta de queso al horno sin base')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: /^No vistos/ }));
    await fireEvent.click(screen.getByRole('button', { name: 'Importantes' }));
    expect(screen.getByText('Tarta de queso al horno sin base')).toBeTruthy();
    expect(screen.queryByText('Crema de calabaza asada con comino y yogur')).toBeNull();

    await fireEvent.change(screen.getByRole('combobox', { name: 'Tipo' }), {
      target: { value: 'article' },
    });
    expect(await screen.findByText('Nada con estos filtros')).toBeTruthy();
  });

  it('should show photos in a grid when the category is shown that way', async () => {
    const { service } = await renderApp('#/categoria/cat-recetas');
    await service.setCategoryView('cat-recetas', 'photos');

    await waitFor(() => expect(document.querySelector('.cards.photos')).not.toBeNull());
  });

  it('should say so when the category no longer exists', async () => {
    await renderApp('#/categoria/no-existe');

    expect(await screen.findByText('Esta categoría ya no existe')).toBeTruthy();
  });

  it('should go back to Categories', async () => {
    const { app } = await renderApp('#/categoria/cat-recetas');

    await fireEvent.click(screen.getByRole('button', { name: /Volver|Atrás/i }));

    await waitFor(() => expect(app.router.route.name).toBe('categories'));
  });
});

describe('All', () => {
  it('should list everything with the important first and search ignoring accents', async () => {
    await renderApp('#/todo');

    const titles = () =>
      within(screen.getByRole('list', { name: 'Guardados' }))
        .getAllByRole('heading')
        .map((heading) => heading.textContent?.trim());
    expect(titles()).toHaveLength(11);
    expect(titles()[0]).toBe('Tarta de queso al horno sin base');

    await fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar en todo' }), {
      target: { value: 'via verde' },
    });

    await waitFor(() =>
      expect(titles()).toEqual(['Vía Verde del Aceite: tramo de Jaén a Alcaudete en bici']),
    );
  });

  it('should explain an empty result', async () => {
    await renderApp('#/todo');

    await fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar en todo' }), {
      target: { value: 'zzzz' },
    });

    expect(await screen.findByText('Nada para «zzzz»')).toBeTruthy();
  });
});

describe('Detail', () => {
  it('should show the title, type, origin, description, summary with its line breaks and note', async () => {
    await renderApp('#/ficha/item-flan');

    expect(((await screen.findByLabelText('Título')) as HTMLInputElement).value).toBe(
      'Flan de huevo en cinco minutos, sin horno',
    );
    expect(screen.getByText(/Reel · Instagram, @lacocinadeinma/)).toBeTruthy();
    expect(screen.getByText(/Cuatro huevos, leche y caramelo/)).toBeTruthy();
    const summary = await screen.findByText(/Ingredientes:/);
    expect(summary.textContent).toContain('\n- 4 huevos\n');
  });

  it('should show the text of the link as text, never as markup', async () => {
    const { service } = await renderApp('#/');
    const saved = await service.save('https://example.com/x');
    await service.setNote(saved.id, '<img src=x onerror=alert(1)>');
    window.location.hash = `#/ficha/${saved.id}`;

    const note = (await screen.findByLabelText('Nota propia')) as HTMLTextAreaElement;
    expect(note.value).toBe('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('should edit the title and the note, and go back to the extracted title', async () => {
    const { app } = await renderApp('#/ficha/item-despensa');
    const title = (await screen.findByLabelText('Título')) as HTMLInputElement;

    await fireEvent.focus(title);
    await fireEvent.input(title, { target: { value: 'Mi despensa' } });
    await fireEvent.blur(title);
    await waitFor(() => expect(app.item('item-despensa')?.customTitle).toBe('Mi despensa'));

    const note = screen.getByLabelText('Nota propia');
    await fireEvent.focus(note);
    await fireEvent.input(note, { target: { value: 'Comprar botes' } });
    await fireEvent.blur(note);
    await waitFor(() => expect(app.item('item-despensa')?.note).toBe('Comprar botes'));

    await fireEvent.focus(title);
    await fireEvent.input(title, { target: { value: '  ' } });
    await fireEvent.blur(title);
    await waitFor(() => expect(app.item('item-despensa')?.customTitle).toBeNull());
    expect(app.item('item-despensa')?.title).toBe(
      'Cómo organizar la despensa para no tirar comida',
    );
  });

  it('should toggle important and seen', async () => {
    const { app } = await renderApp('#/ficha/item-via-verde');

    await fireEvent.click(await screen.findByRole('button', { name: 'Importante' }));
    await waitFor(() => expect(app.item('item-via-verde')?.starred).toBe(true));
    await fireEvent.click(screen.getByRole('button', { name: 'Visto' }));
    await waitFor(() => expect(app.item('item-via-verde')?.read).toBe(true));
  });

  it('should open the original outside the app, without marking it seen', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { app } = await renderApp('#/ficha/item-via-verde');

    await fireEvent.click(await screen.findByRole('button', { name: /Abrir original/ }));

    expect(open).toHaveBeenCalledWith(
      'https://rutasenbici.net/via-verde-del-aceite-jaen-alcaudete',
      '_blank',
      'noopener,noreferrer',
    );
    expect(app.item('item-via-verde')?.read).toBe(false);
    open.mockRestore();
  });

  it('should never open a link that is not http', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { openOriginal } = await import('../lib/format');

    openOriginal('about:blank');

    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('should place it from the detail', async () => {
    const { app } = await renderApp('#/ficha/item-via-verde');

    await fireEvent.click(await screen.findByRole('button', { name: /Categoría/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Viajes/ }));

    await waitFor(() => expect(app.item('item-via-verde')?.categoryId).toBe('cat-viajes'));
  });

  it('should delete with undo and go back', async () => {
    const { app } = await renderApp('#/todo');
    await fireEvent.click(screen.getByText('Cómo organizar la despensa para no tirar comida'));
    await fireEvent.click(await screen.findByRole('button', { name: 'Borrar' }));

    await waitFor(() => expect(app.item('item-despensa')).toBeUndefined());
    // Back is asynchronous: let it finish so it does not leak into the next test.
    await waitFor(() => expect(app.router.route.name).toBe('all'));
    await fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-despensa')).toBeDefined());
  });

  it('should say so when the item is gone', async () => {
    await renderApp('#/ficha/no-existe');

    expect(await screen.findByText('Este guardado ya no está')).toBeTruthy();
  });
});
