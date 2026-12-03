import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-utils';

describe('Manage categories', () => {
  it('should create a category', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.input(screen.getAllByLabelText('Nueva categoría')[0] as HTMLElement, {
      target: { value: 'Lecturas' },
    });
    await fireEvent.click(screen.getAllByRole('button', { name: 'Añadir' })[0] as HTMLElement);

    await waitFor(() => expect(app.categories.map((c) => c.name)).toContain('Lecturas'));
  });

  it('should create a subcategory under a category', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.input(screen.getByLabelText('Añadir subcategoría en Casa'), {
      target: { value: 'Cocina' },
    });
    const section = screen.getByRole('region', { name: 'Casa' });
    await fireEvent.click(within(section).getByRole('button', { name: 'Añadir' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.name === 'Cocina')?.parentId).toBe('cat-casa'),
    );
  });

  it('should rename a category and a subcategory', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.change(screen.getByLabelText('Nombre de Recetas'), {
      target: { value: 'Recetas de diario' },
    });
    await fireEvent.change(screen.getByLabelText('Nombre de Postres'), {
      target: { value: 'Dulces' },
    });

    await waitFor(() => {
      const names = app.categories.map((c) => c.name);
      expect(names).toContain('Recetas de diario');
      expect(names).toContain('Dulces');
    });
  });

  it('should reorder inside a level', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Bajar Trabajo' }));

    await waitFor(() =>
      expect(app.categories.filter((c) => !c.parentId).map((c) => c.name)).toEqual([
        'Casa',
        'Trabajo',
        'Recetas',
        'Madrid',
        'Viajes',
      ]),
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Subir Pasta' }));
    await waitFor(() => {
      const subs = app.categories.filter((c) => c.parentId === 'cat-recetas');
      expect(subs.map((c) => c.name)).toEqual(['Pasta', 'Postres']);
    });
  });

  it('should change how a category is shown', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const section = screen.getByRole('region', { name: 'Recetas' });

    await fireEvent.click(within(section).getByRole('button', { name: 'Fotos' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.id === 'cat-recetas')?.view).toBe('photos'),
    );
  });

  it('should ask before deleting, with the count, and send the items to the inbox', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Recetas' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Se borran también sus 2 subcategorías/)).toBeTruthy();
    expect(within(dialog).getByText(/vuelven a la Bandeja/)).toBeTruthy();
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar' }));

    await waitFor(() => expect(app.categories.map((c) => c.id)).not.toContain('cat-recetas'));
    expect(app.categories.map((c) => c.id)).not.toContain('sub-postres');
    expect(app.item('item-tarta')?.categoryId).toBeNull();
    expect(app.item('item-calabaza')?.categoryId).toBeNull();
  });

  it('should keep the category when the deletion is cancelled', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Casa' }));
    const dialog = await screen.findByRole('dialog');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(app.categories.map((c) => c.id)).toContain('cat-casa');
  });

  it('should say when a change fails offline', async () => {
    await renderApp('#/categorias/gestionar', { online: false });

    await fireEvent.click(screen.getByRole('button', { name: 'Bajar Trabajo' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
