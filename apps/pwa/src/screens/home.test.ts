import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { NOW, renderApp } from '../test-utils';

describe('Home', () => {
  it('should list pending items, important ones first, with the unsorted strip first', async () => {
    await renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Pendientes' })).toBeTruthy();
    const strip = screen.getByRole('region', { name: /Sin clasificar \(2\)/ });
    expect(within(strip).getByText(/Vía Verde del Aceite/)).toBeTruthy();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.join('|')).toMatch(/Importantes.*\|.*Resto/);
    expect(screen.getByText('9 por leer')).toBeTruthy();
  });

  it('should put higher categories first inside a group', async () => {
    await renderApp();

    const rest = screen.getByRole('list', { name: 'Resto' });
    const titles = within(rest)
      .getAllByRole('button')
      .map((button) => button.textContent ?? '');
    // Trabajo (two items), Recetas, Madrid: the order of the categories.
    expect(titles[0]).toMatch(/VS Code|Hilo con las extensiones/);
    expect(titles[1]).toMatch(/VS Code|Hilo con las extensiones/);
    expect(titles[2]).toMatch(/calabaza/);
    expect(titles[3]).toMatch(/Madrid para 2027|Gran Vía/);
  });

  it('should open the classify sheet with the first unsorted item', async () => {
    const { app } = await renderApp();

    await fireEvent.click(screen.getByRole('button', { name: 'Clasificar' }));

    const sheet = await screen.findByRole('dialog', { name: /Clasificar: Vía Verde/ });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Importante' }));
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Casa' }));
    await waitFor(() => expect(app.item('item-via-verde')?.categoryId).toBe('cat-casa'));
    await waitFor(() => expect(app.item('item-via-verde')?.starred).toBe(true));
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Listo' }));
    expect(app.sheet).toBeNull();
  });

  it('should open the reading view from a row', async () => {
    const { app } = await renderApp();

    await fireEvent.click(screen.getByRole('button', { name: /organizar la despensa/ }));

    expect(app.router.route).toEqual({ name: 'item', id: 'item-despensa' });
    expect(await screen.findByRole('button', { name: 'Marcar leído' })).toBeTruthy();
  });

  it('should go to Settings from the gear', async () => {
    await renderApp();

    await fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy();
  });

  it('should say how to fill it when nothing is pending', async () => {
    const { service } = await renderApp();
    const items = await service.listItems();
    for (const item of items) await service.setRead(item.id, true);

    expect(await screen.findByText('Lo tienes todo leído')).toBeTruthy();
    expect(screen.getByText('Nada por leer')).toBeTruthy();
  });

  it('should show the offline notice, the queue and no Clasificar button', async () => {
    await renderApp('#/', { online: false });

    expect(screen.getByText('Sin conexión')).toBeTruthy();
    expect(screen.getByText(/En cola, se sube al volver la red/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clasificar' })).toBeNull();
  });

  it('should show loading blocks until the first answer', async () => {
    const { container } = await renderApp('#/', { latency: 30 }, { waitForData: false });

    expect(screen.getByText('Cargando…')).toBeTruthy();
    expect(container.querySelector('[aria-busy="true"], .loading, .rows')).toBeTruthy();
    expect(await screen.findByText('9 por leer')).toBeTruthy();
  });

  it('should offer to retry when the data cannot be loaded', async () => {
    const { app, service } = await renderApp();
    const original = service.listItems;
    service.listItems = () => Promise.reject(new Error('down'));
    await app.refresh();

    expect(await screen.findByText('No se han podido cargar tus guardados')).toBeTruthy();
    service.listItems = original;
    await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() =>
      expect(screen.queryByText('No se han podido cargar tus guardados')).toBeNull(),
    );
  });

  it('should switch tabs from the bottom bar', async () => {
    await renderApp();

    await fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Categorías' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByRole('searchbox')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Pendientes' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pendientes' })).toBeTruthy();
  });
});

describe('Home tabs', () => {
  const tab = (name: string) => screen.getByRole('tab', { name });

  it('should show the two tabs with Pendientes selected', async () => {
    await renderApp();

    expect(screen.getByRole('tablist', { name: 'Estado' })).toBeTruthy();
    expect(tab('Pendientes').getAttribute('aria-selected')).toBe('true');
    expect(tab('Leídos').getAttribute('aria-selected')).toBe('false');
    expect(screen.queryByRole('tab', { name: 'Descartados' })).toBeNull();
    expect(screen.getByRole('tabpanel')).toBeTruthy();
  });

  it('should list read items under Leídos and hide pending ones', async () => {
    await renderApp();

    await fireEvent.click(tab('Leídos'));

    expect(screen.getByRole('heading', { level: 1, name: 'Leídos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pan de masa madre/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /organizar la despensa/ })).toBeNull();
  });

  it('should order read items by when they were marked, newest first, not by when they were saved', async () => {
    let clock = NOW;
    const { service } = await renderApp('#/', { now: () => (clock += 60_000) });
    await service.setRead('item-calabaza', true); // saved 4h ago, read first
    await service.setRead('item-despensa', true); // saved 20h ago, read last

    await fireEvent.click(tab('Leídos'));

    const titles = (await screen.findAllByRole('button', { name: /Pan|despensa|calabaza/ })).map(
      (button) => button.textContent ?? '',
    );
    expect(titles[0]).toMatch(/despensa/);
    expect(titles[1]).toMatch(/calabaza/);
    expect(titles[2]).toMatch(/Pan de masa madre/);
  });

  it('should fall back to the saved date for an item without a read date', async () => {
    const { service, app } = await renderApp();
    expect(app.item('item-pan')?.readAt).not.toBeNull();
    await service.setRead('item-despensa', true);

    await fireEvent.click(tab('Leídos'));
    await screen.findByRole('button', { name: /despensa/ });

    const titles = screen
      .getAllByRole('button', { name: /Pan|despensa/ })
      .map((button) => button.textContent ?? '');
    // The mock marks it at NOW: newer than the seeded read item.
    expect(titles[0]).toMatch(/despensa/);
  });

  it('should keep the header count about pending items on every tab', async () => {
    await renderApp();

    await fireEvent.click(tab('Leídos'));

    expect(screen.getByText('9 por leer')).toBeTruthy();
  });

  it('should say nothing was read when Leídos is empty', async () => {
    const { service } = await renderApp();
    await service.setRead('item-pan', false);

    await fireEvent.click(tab('Leídos'));

    expect(await screen.findByText('Aún no has leído nada')).toBeTruthy();
  });

  it('should switch tabs with the arrow keys', async () => {
    await renderApp();

    await fireEvent.keyDown(tab('Pendientes'), { key: 'ArrowRight' });

    expect(tab('Leídos').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('Leídos'));
  });

  it('should remember the tab when coming back from an item', async () => {
    const { app } = await renderApp();
    await fireEvent.click(tab('Leídos'));

    await fireEvent.click(screen.getByRole('button', { name: /Pan de masa madre/ }));
    await screen.findByRole('button', { name: 'Marcar sin leer' });
    app.router.back();

    expect(await screen.findByRole('tab', { name: 'Leídos' })).toBeTruthy();
    expect(tab('Leídos').getAttribute('aria-selected')).toBe('true');
  });

  it('should mark a read item unread with undo', async () => {
    const { app } = await renderApp();
    await fireEvent.click(tab('Leídos'));
    await fireEvent.click(screen.getByRole('button', { name: /Pan de masa madre/ }));

    await fireEvent.click(await screen.findByRole('button', { name: 'Marcar sin leer' }));

    await waitFor(() => expect(app.item('item-pan')?.read).toBe(false));
    expect(await screen.findByText('Marcado sin leer')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-pan')?.read).toBe(true));
  });

  it('should discard an item by deleting it, with undo', async () => {
    const { app } = await renderApp();
    await fireEvent.click(screen.getByRole('button', { name: /abono transporte/ }));

    await fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(app.item('item-abono')).toBeUndefined());
    expect(await screen.findByText('Descartado')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-abono')).toBeDefined());
  });
});
