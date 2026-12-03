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

  it('should reject changes offline and keep search and reads working', async () => {
    const service = createMockService({ online: false });

    await expect(service.setRead('item-despensa', true)).rejects.toThrow('offline');
    expect(
      await service.search({
        query: 'despensa',
        read: 'all',
        starred: 'all',
        source: 'all',
        category: 'all',
      }),
    ).toHaveLength(1);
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

  it('should filter by read, starred and category', async () => {
    const service = createMockService({ online: true });
    const base = {
      query: '',
      read: 'all',
      starred: 'all',
      source: 'all',
      category: 'all',
    } as const;

    const starred = await service.search({ ...base, starred: true });
    const read = await service.search({ ...base, read: true });
    const inbox = await service.search({ ...base, category: 'none' });

    expect({
      starred: starred.every(({ item }) => item.starred) && starred.length > 0,
      read: read.every(({ item }) => item.read) && read.length > 0,
      inbox: inbox.every(({ item }) => item.categoryId === null) && inbox.length > 0,
    }).toEqual({ starred: true, read: true, inbox: true });
  });

  it('should not duplicate a category with the same name', async () => {
    const service = createMockService({ online: true });

    const category = await service.createCategory('casa');

    expect(category.id).toBe('cat-casa');
    expect(await service.listCategories()).toHaveLength(5);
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
