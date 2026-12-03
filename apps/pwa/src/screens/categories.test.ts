import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-utils';

describe('Categories screen', () => {
  it('should draw a shelf per category with its count and what is unseen', async () => {
    await renderApp('#/categorias');

    const recetas = screen.getByRole('region', { name: 'Recetas' });
    expect(within(recetas).getByText('4 guardados')).toBeTruthy();
    expect(within(recetas).getByText(/sin ver/)).toBeTruthy();
    expect(screen.getAllByRole('region').length).toBeGreaterThanOrEqual(5);
  });

  it('should open a category when its shelf is tapped', async () => {
    const { app } = await renderApp('#/categorias');
    const casa = screen.getByRole('region', { name: 'Casa' });

    await fireEvent.click(within(casa).getAllByRole('button')[0] as HTMLElement);

    expect(app.router.route).toEqual({ name: 'category', id: 'cat-casa' });
  });

  it('should open a subcategory from its chip and filtered from its counter', async () => {
    const { app } = await renderApp('#/categorias');

    await fireEvent.click(screen.getByRole('button', { name: 'Pasta: 1 guardado' }));
    expect(app.router.route).toEqual({ name: 'category', id: 'cat-recetas', subId: 'sub-pasta' });
    app.router.go({ name: 'categories' });

    await fireEvent.click(await screen.findByRole('button', { name: /Postres: 1 sin ver/ }));
    expect(app.router.route).toEqual({
      name: 'category',
      id: 'cat-recetas',
      subId: 'sub-postres',
      unseen: true,
    });
  });

  it('should show a shelf without subcategories and without chips', async () => {
    await renderApp('#/categorias');
    const casa = screen.getByRole('region', { name: 'Casa' });

    expect(within(casa).queryByRole('list')).toBeNull();
  });

  it('should go to Gestionar from Editar', async () => {
    const { app } = await renderApp('#/categorias');

    await fireEvent.click(screen.getByRole('button', { name: 'Editar' }));

    expect(app.router.route).toEqual({ name: 'manage' });
  });

  it('should show the first-time state and send to Gestionar to create one', async () => {
    const { app } = await renderApp('#/categorias');
    for (const root of app.categories.filter((c) => !c.parentId)) {
      await app.service.deleteCategory(root.id);
    }
    await waitFor(() => expect(app.categories).toHaveLength(0));

    expect(await screen.findByText('Todavía no hay categorías')).toBeTruthy();
    expect(
      screen.getByText('Crea una para empezar a ordenar. Lo que guardes antes irá a la Bandeja.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Crear categoría' }));

    expect(app.router.route).toEqual({ name: 'manage' });
  });

  it('should keep working with reduced motion', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList) as typeof window.matchMedia;
    try {
      const { app } = await renderApp('#/categorias/gestionar');
      await fireEvent.click(screen.getByRole('button', { name: 'Bajar Trabajo' }));
      await waitFor(() =>
        expect(app.categories.find((c) => c.id === 'cat-trabajo')!.order).toBeGreaterThan(
          app.categories.find((c) => c.id === 'cat-casa')!.order,
        ),
      );
    } finally {
      window.matchMedia = original;
    }
  });
});
