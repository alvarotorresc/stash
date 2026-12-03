import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import type { AppState } from '../lib/app.svelte';
import { renderApp } from '../test-utils';

const rootNames = (app: AppState) =>
  app.categories
    .filter((c) => !c.parentId)
    .sort((a, b) => a.order - b.order)
    .map((c) => c.name);

describe('Manage categories', () => {
  it('should show a group per category with its counts, view and subcategories', async () => {
    await renderApp('#/categorias/gestionar');

    const recetas = screen.getByRole('region', { name: 'Recetas' });
    expect(within(recetas).getByText(/4 guardados, 2 subcategorías · Lista/)).toBeTruthy();
    expect(within(recetas).getByText('Postres')).toBeTruthy();
    expect(within(recetas).getByText('Pasta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar Recetas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Renombrar Postres' })).toBeTruthy();
  });

  it('should give every row the 48 px buttons: order, edit and delete', async () => {
    await renderApp('#/categorias/gestionar');

    for (const name of ['Subir Casa', 'Bajar Casa', 'Editar Casa', 'Borrar Casa']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('should create a category from the inline field and clear it', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    const field = screen.getByLabelText('Nueva categoría') as HTMLInputElement;
    await fireEvent.input(field, { target: { value: 'Lecturas' } });
    await fireEvent.submit(field.closest('form') as HTMLFormElement);

    await waitFor(() => expect(app.categories.map((c) => c.name)).toContain('Lecturas'));
    expect(app.categories.find((c) => c.name === 'Lecturas')?.parentId).toBeNull();
    expect(screen.getByRole('region', { name: 'Lecturas' })).toBeTruthy();
    expect(field.value).toBe('');
  });

  it('should close the new category field with Cancelar', async () => {
    await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByLabelText('Nueva categoría')).toBeNull();
  });

  it('should not create a category with a name that already exists', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const before = app.categories.length;

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    const field = screen.getByLabelText('Nueva categoría');
    await fireEvent.input(field, { target: { value: ' casa ' } });
    await fireEvent.submit(field.closest('form') as HTMLFormElement);

    expect(await screen.findByText('Ya existe una categoría con ese nombre.')).toBeTruthy();
    expect(app.categories).toHaveLength(before);
  });

  it('should create a subcategory under a category', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const section = screen.getByRole('region', { name: 'Casa' });

    await fireEvent.click(within(section).getByRole('button', { name: /Añadir subcategoría/ }));
    const field = within(section).getByLabelText('Nombre de la subcategoría');
    await fireEvent.input(field, { target: { value: 'Cocina' } });
    await fireEvent.click(within(section).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.name === 'Cocina')?.parentId).toBe('cat-casa'),
    );
    // The field closes once it is created.
    expect(within(section).queryByLabelText('Nombre de la subcategoría')).toBeNull();
    expect(within(section).getByText('Cocina')).toBeTruthy();
  });

  it('should reject a subcategory that exists under the same category', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const section = screen.getByRole('region', { name: 'Recetas' });

    await fireEvent.click(within(section).getByRole('button', { name: /Añadir subcategoría/ }));
    const field = within(section).getByLabelText('Nombre de la subcategoría');
    await fireEvent.input(field, { target: { value: 'postres' } });
    await fireEvent.click(within(section).getByRole('button', { name: 'Guardar' }));

    expect(
      await within(section).findByText('Ya existe una subcategoría con ese nombre.'),
    ).toBeTruthy();
    expect(app.categories.filter((c) => c.parentId === 'cat-recetas')).toHaveLength(2);
  });

  it('should keep subcategories to one level: no way to add inside a subcategory', async () => {
    await renderApp('#/categorias/gestionar');

    // One add button per category, none per subcategory.
    expect(screen.getAllByRole('button', { name: /Añadir subcategoría/ })).toHaveLength(5);
    await fireEvent.click(screen.getByRole('button', { name: 'Renombrar Postres' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar subcategoría' });
    expect(within(sheet).queryByRole('group', { name: 'Ver como' })).toBeNull();
  });

  it('should rename a category from the edit sheet', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Editar Recetas' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar categoría' });
    await fireEvent.input(within(sheet).getByLabelText('Nombre'), {
      target: { value: 'Recetas de diario' },
    });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.id === 'cat-recetas')?.name).toBe('Recetas de diario'),
    );
  });

  it('should rename a subcategory', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Renombrar Postres' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar subcategoría' });
    await fireEvent.input(within(sheet).getByLabelText('Nombre'), { target: { value: 'Dulces' } });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.id === 'sub-postres')?.name).toBe('Dulces'),
    );
  });

  it('should refuse an empty name and a name taken by a sibling', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Editar Recetas' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar categoría' });
    const field = within(sheet).getByLabelText('Nombre');
    await fireEvent.input(field, { target: { value: '  ' } });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(await within(sheet).findByText('Escribe un nombre.')).toBeTruthy();

    await fireEvent.input(field, { target: { value: 'casa' } });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(await within(sheet).findByText('Ya existe una categoría con ese nombre.')).toBeTruthy();
    expect(app.categories.find((c) => c.id === 'cat-recetas')?.name).toBe('Recetas');
  });

  it('should close the sheet without changes when nothing was edited', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const before = JSON.stringify(app.categories);

    await fireEvent.click(screen.getByRole('button', { name: 'Editar Casa' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar categoría' });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));

    expect(JSON.stringify(app.categories)).toBe(before);
  });

  it('should choose how a category is seen, only for root categories', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Editar Recetas' }));
    const sheet = await screen.findByRole('dialog', { name: 'Editar categoría' });
    const view = within(sheet).getByRole('group', { name: 'Ver como' });
    expect(within(view).getByRole('button', { name: 'Lista', pressed: true })).toBeTruthy();
    await fireEvent.click(within(view).getByRole('button', { name: 'Fotos' }));
    expect(within(view).getByRole('button', { name: 'Fotos', pressed: true })).toBeTruthy();
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(app.categories.find((c) => c.id === 'cat-recetas')?.view).toBe('photos'),
    );
    expect(
      within(screen.getByRole('region', { name: 'Recetas' })).getByText(/· Fotos/),
    ).toBeTruthy();
  });

  it('should reorder categories and subcategories inside their level', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Bajar Trabajo' }));
    await waitFor(() =>
      expect(rootNames(app)).toEqual(['Casa', 'Trabajo', 'Recetas', 'Madrid', 'Viajes']),
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Subir Pasta' }));
    await waitFor(() => {
      const subs = app.categories.filter((c) => c.parentId === 'cat-recetas');
      expect(subs.sort((a, b) => a.order - b.order).map((c) => c.name)).toEqual([
        'Pasta',
        'Postres',
      ]);
    });
  });

  it('should ignore the arrows at the ends of a level', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const before = rootNames(app);

    const up = screen.getByRole('button', { name: 'Subir Trabajo' });
    const down = screen.getByRole('button', { name: 'Bajar Viajes' });
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(down.getAttribute('aria-disabled')).toBe('true');
    await fireEvent.click(up);
    await fireEvent.click(down);

    expect(rootNames(app)).toEqual(before);
  });

  it('should ask before deleting, with the count, and send the items to the inbox', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Recetas' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Borrar Recetas')).toBeTruthy();
    expect(
      within(dialog).getByText(
        'Sus 4 guardados vuelven a la Bandeja y se borran sus 2 subcategorías.',
      ),
    ).toBeTruthy();
    expect(app.categories.map((c) => c.id)).toContain('cat-recetas');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar categoría' }));

    await waitFor(() => expect(app.categories.map((c) => c.id)).not.toContain('cat-recetas'));
    expect(app.categories.map((c) => c.id)).not.toContain('sub-postres');
    expect(app.item('item-tarta')?.categoryId).toBeNull();
    expect(app.item('item-calabaza')?.categoryId).toBeNull();
  });

  it('should offer Deshacer after deleting a category and bring everything back', async () => {
    const { app } = await renderApp('#/categorias/gestionar');
    const before = app.categories.map((c) => [c.id, c.name, c.parentId, c.view, c.order]);
    const placed = ['item-tarta', 'item-calabaza', 'item-carbonara'].map((id) => [
      id,
      app.item(id)?.categoryId,
    ]);

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Recetas' }));
    const dialog = await screen.findByRole('dialog');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar categoría' }));

    expect(await screen.findByText('Categoría borrada')).toBeTruthy();
    await waitFor(() => expect(app.categories.map((c) => c.id)).not.toContain('sub-postres'));
    await fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(app.categories.map((c) => c.id)).toContain('cat-recetas'));
    expect(app.categories.map((c) => [c.id, c.name, c.parentId, c.view, c.order])).toEqual(
      expect.arrayContaining(before),
    );
    expect(app.categories).toHaveLength(before.length);
    expect(placed.map(([id]) => [id, app.item(id as string)?.categoryId])).toEqual(placed);
  });

  it('should not offer Deshacer when the deletion is cancelled', async () => {
    await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Recetas' }));
    const dialog = await screen.findByRole('dialog');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByText('Categoría borrada')).toBeNull();
  });

  it('should delete a subcategory and keep its category', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Postres' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Su guardado vuelve a la Bandeja.')).toBeTruthy();
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar subcategoría' }));

    await waitFor(() => expect(app.categories.map((c) => c.id)).not.toContain('sub-postres'));
    expect(app.categories.map((c) => c.id)).toContain('cat-recetas');
  });

  it('should say when there is nothing to send back', async () => {
    await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Viajes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('No tiene guardados.')).toBeTruthy();
  });

  it('should keep the category when the deletion is cancelled', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Borrar Casa' }));
    const dialog = await screen.findByRole('dialog');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(app.categories.map((c) => c.id)).toContain('cat-casa');
  });

  it('should go back to Categorías', async () => {
    const { app } = await renderApp('#/categorias/gestionar');

    await fireEvent.click(screen.getByRole('button', { name: 'Volver' }));

    await waitFor(() => expect(app.router.route.name).toBe('categories'));
  });

  describe('without a connection', () => {
    it('should ignore every change and leave the notice to the global one', async () => {
      const { app } = await renderApp('#/categorias/gestionar', { online: false });
      const before = JSON.stringify(app.categories);

      expect(screen.getAllByText('Sin conexión')).toHaveLength(1);
      expect(screen.queryByText(/Para crear o cambiar algo hace falta red/)).toBeNull();
      const buttons = [
        screen.getByRole('button', { name: 'Bajar Trabajo' }),
        screen.getByRole('button', { name: 'Editar Casa' }),
        screen.getByRole('button', { name: 'Borrar Casa' }),
        screen.getByRole('button', { name: 'Nueva categoría' }),
        screen.getAllByRole('button', { name: /Añadir subcategoría/ })[0] as HTMLElement,
      ];
      for (const button of buttons) {
        expect(button.getAttribute('aria-disabled')).toBe('true');
        await fireEvent.click(button);
      }

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.queryByLabelText('Nueva categoría')).toBeNull();
      expect(JSON.stringify(app.categories)).toBe(before);
    });
  });

  describe('first time, without categories', () => {
    it('should offer the field to create the first one', async () => {
      const { app } = await renderApp('#/categorias/gestionar');
      for (const root of app.categories.filter((c) => !c.parentId)) {
        await app.service.deleteCategory(root.id);
      }
      await waitFor(() => expect(app.categories).toHaveLength(0));

      expect(await screen.findByText('Todavía no hay categorías')).toBeTruthy();
      const field = screen.getByLabelText('Nueva categoría');
      expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
      await fireEvent.input(field, { target: { value: 'Lecturas' } });
      await fireEvent.submit(field.closest('form') as HTMLFormElement);

      await waitFor(() => expect(app.categories.map((c) => c.name)).toEqual(['Lecturas']));
      expect(screen.queryByText('Todavía no hay categorías')).toBeNull();
    });
  });
});
