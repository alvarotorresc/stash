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

    await fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /^Colocar/ }));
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
    expect(await screen.findByText('Todo colocado')).toBeTruthy();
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
