import { describe, expect, it, vi } from 'vitest';
import { createMockService } from './mockService';

describe('mock service', () => {
  it('should upload the queue when the connection comes back', async () => {
    const service = createMockService();
    window.dispatchEvent(new Event('offline'));
    expect(service.isOnline()).toBe(false);
    const listener = vi.fn();
    service.subscribe(listener);

    const saved = await service.save('https://example.com/sin-red');
    expect(saved.queued).toBe(true);
    window.dispatchEvent(new Event('online'));

    expect(listener).toHaveBeenCalled();
    const items = await service.listItems();
    expect(items.some((item) => item.queued)).toBe(false);
  });

  it('should return the existing item when the same link is saved twice', async () => {
    const service = createMockService({ online: true });

    const first = await service.save('https://lacocinaordenada.es/organizar-la-despensa');
    const fresh = await service.save('https://example.com/nuevo');

    expect({ id: first.id, already: first.alreadySaved, fresh: fresh.alreadySaved }).toEqual({
      id: 'item-despensa',
      already: true,
      fresh: false,
    });
  });

  it('should reject changes offline and keep reads working', async () => {
    const service = createMockService({ online: false });

    await expect(service.setRead('item-despensa', true)).rejects.toThrow('offline');
    await expect(service.place('item-despensa', null)).rejects.toThrow('offline');
    expect((await service.listItems()).length).toBeGreaterThan(0);
    expect(await service.getItem('nada')).toBeNull();
  });

  it('should mark read with a date and undo it', async () => {
    const service = createMockService({ online: true, now: () => 1000 });

    const undo = await service.setRead('item-despensa', true);
    const marked = await service.getItem('item-despensa');
    await undo();
    const back = await service.getItem('item-despensa');

    expect({ marked: [marked?.read, marked?.readAt], back: [back?.read, back?.readAt] }).toEqual({
      marked: [true, 1000],
      back: [false, null],
    });
  });

  it('should delete an item and bring it back where it was with undo', async () => {
    const service = createMockService({ online: true });
    const before = (await service.listItems()).map(({ id }) => id);

    const undo = await service.deleteItem('item-despensa');
    const gone = (await service.listItems()).map(({ id }) => id);
    await undo();

    expect({
      gone: gone.includes('item-despensa'),
      back: (await service.listItems()).map(({ id }) => id),
    }).toEqual({ gone: false, back: before });
  });

  it('should place, star, retitle and annotate an item', async () => {
    const service = createMockService({ online: true });

    await service.place('item-via-verde', 'sub-postres');
    await service.setStarred('item-via-verde', true);
    await service.setTitle('item-via-verde', ' Ruta ');
    await service.setNote('item-via-verde', 'a\nb');
    const edited = await service.getItem('item-via-verde');
    await service.setTitle('item-via-verde', null);
    const cleared = await service.getItem('item-via-verde');

    expect({
      edited: [edited?.categoryId, edited?.starred, edited?.title, edited?.note],
      cleared: [cleared?.title, cleared?.customTitle],
    }).toEqual({
      edited: ['sub-postres', true, 'Ruta', 'a\nb'],
      cleared: ['Vía Verde del Aceite: tramo de Jaén a Alcaudete en bici', null],
    });
    await expect(service.place('item-via-verde', 'nope')).rejects.toThrow('failed');
  });

  it('should not duplicate a category with the same name at the same level', async () => {
    const service = createMockService({ online: true });

    const again = await service.createCategory('casa');
    const nested = await service.createCategory('Casa', 'cat-recetas');

    expect(again.id).toBe('cat-casa');
    expect(nested.id).not.toBe('cat-casa');
    expect(nested.parentId).toBe('cat-recetas');
  });

  it('should keep a single level of subcategories', async () => {
    const service = createMockService({ online: true });

    await expect(service.createCategory('Tartas', 'sub-postres')).rejects.toThrow('failed');
    await expect(service.createCategory('Sola', 'missing')).rejects.toThrow('failed');
    await expect(service.createCategory('  ')).rejects.toThrow('failed');
  });

  it('should rename, reorder inside a level and change the view', async () => {
    const service = createMockService({ online: true });

    await service.renameCategory('sub-pasta', 'Pastas');
    await service.reorderCategories(['sub-pasta', 'sub-postres']);
    await service.setCategoryView('cat-recetas', 'photos');
    const list = await service.listCategories();

    expect({
      name: list.find((entry) => entry.id === 'sub-pasta')?.name,
      orders: ['sub-pasta', 'sub-postres'].map((id) => list.find((e) => e.id === id)?.order),
      view: list.find((entry) => entry.id === 'cat-recetas')?.view,
    }).toEqual({ name: 'Pastas', orders: [0, 1], view: 'photos' });
    await expect(service.reorderCategories(['cat-recetas', 'sub-pasta'])).rejects.toThrow('failed');
    await expect(service.renameCategory('sub-pasta', ' ')).rejects.toThrow('failed');
  });

  it('should delete a category with its subcategories and send the items to the inbox', async () => {
    const service = createMockService({ online: true });

    await service.deleteCategory('cat-recetas');
    const categories = (await service.listCategories()).map((entry) => entry.id);
    const items = await service.listItems();

    expect(categories.some((id) => ['cat-recetas', 'sub-postres', 'sub-pasta'].includes(id))).toBe(
      false,
    );
    expect(items.find((item) => item.id === 'item-tarta')?.categoryId).toBeNull();
    expect(items.find((item) => item.id === 'item-calabaza')?.categoryId).toBeNull();
  });

  it('should bring a deleted category back with undo: subcategories and every item', async () => {
    const service = createMockService({ online: true });
    const before = await service.listCategories();
    const places = (items: { id: string; categoryId: string | null }[]) =>
      items.map(({ id, categoryId }) => [id, categoryId]);
    const itemsBefore = places(await service.listItems());

    const undo = await service.deleteCategory('cat-recetas');
    await undo();

    expect(await service.listCategories()).toEqual(before);
    expect(places(await service.listItems())).toEqual(itemsBefore);
  });

  it('should leave an item placed elsewhere since the category was deleted', async () => {
    const service = createMockService({ online: true });

    const undo = await service.deleteCategory('cat-recetas');
    await service.place('item-tarta', 'cat-casa');
    await service.deleteItem('item-calabaza');
    await undo();

    const items = await service.listItems();
    expect(items.find((item) => item.id === 'item-tarta')?.categoryId).toBe('cat-casa');
    expect(items.some((item) => item.id === 'item-calabaza')).toBe(false);
  });

  it('should refuse the undo of a deleted category without a connection', async () => {
    const service = createMockService();
    const undo = await service.deleteCategory('cat-viajes');
    window.dispatchEvent(new Event('offline'));

    await expect(undo()).rejects.toThrow('offline');
    window.dispatchEvent(new Event('online'));
  });

  it('should read a link that gave nothing again, keeping the title and the note', async () => {
    const service = createMockService({ online: true });
    const saved = await service.save('https://sin-lectura.example.com/a');
    await service.setTitle(saved.id, 'Mío');
    await service.setNote(saved.id, 'nota');

    const found = await service.retryExtraction(saved.id);
    const detail = await service.getItem(saved.id);
    await service.setTitle(saved.id, null);

    expect({ saved: saved.status, found, status: detail?.status, title: detail?.title }).toEqual({
      saved: 'unreadable',
      found: true,
      status: 'ready',
      title: 'Mío',
    });
    expect((await service.getItem(saved.id))?.title).toBe('Página leída de nuevo');
    expect(detail?.note).toBe('nota');
  });

  it('should say a link that never reads still gives nothing, and refuse offline or queued', async () => {
    const service = createMockService({ online: true });
    const never = await service.save('https://sin-lectura.example.com/siempre');

    expect(await service.retryExtraction(never.id)).toBe(false);
    expect((await service.getItem(never.id))?.status).toBe('unreadable');
    expect(await service.retryExtraction('item-cola')).toBe(false);
    const offline = createMockService({ online: false });
    await expect(offline.retryExtraction('item-flan')).rejects.toThrow('offline');
  });

  it('should wait the configured latency', async () => {
    vi.useFakeTimers();
    const service = createMockService({ online: true, latency: 100 });
    const pending = service.getSession();
    await vi.advanceTimersByTimeAsync(100);

    expect((await pending)?.email).toBe('maria@ejemplo.com');
    vi.useRealTimers();
  });
});
