import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppState } from './app.svelte';
import { feedback } from './feedback';
import { createMockService } from './mock/mockService';

vi.mock('./feedback', () => ({ feedback: vi.fn() }));

const NOW = Date.UTC(2026, 10, 5, 10, 0, 0);

async function started() {
  const service = createMockService({ online: true, now: () => NOW });
  const app = new AppState(service);
  await app.start();
  return { app, service };
}

/** The moments the app asked feedback to play, in order. */
const played = () => vi.mocked(feedback).mock.calls.map(([moment]) => moment);

beforeEach(() => {
  vi.mocked(feedback).mockClear();
});

describe('feedback on the app events', () => {
  it('should confirm a shared link with save', async () => {
    const { app } = await started();
    await app.saveShared('https://ejemplo.com/articulo-nuevo');
    expect(played()).toEqual(['save']);
  });

  it('should signal a failed save with error, and not with save', async () => {
    const { app, service } = await started();
    service.save = () => Promise.reject(new Error('network'));
    await app.saveShared('https://ejemplo.com/articulo-nuevo');
    expect(played()).toEqual(['error']);
    expect(app.failure).not.toBeNull();
  });

  it('should confirm a discard with delete', async () => {
    const { app } = await started();
    const id = app.items[0]?.id ?? '';
    await app.discard(id);
    expect(played()).toEqual(['delete']);
  });

  it('should not confirm a discard that failed', async () => {
    const { app, service } = await started();
    service.deleteItem = () => Promise.reject(new Error('network'));
    const done = await app.discard(app.items[0]?.id ?? '');
    expect(done).toBe(false);
    expect(played()).toEqual([]);
    expect(app.failure).not.toBeNull();
  });

  it('should confirm a restored item with undo, after the delete', async () => {
    const { app } = await started();
    await app.discard(app.items[0]?.id ?? '');
    const toastId = app.toast?.id;
    expect(toastId).toBeDefined();
    await app.undo(toastId as NonNullable<typeof toastId>);
    expect(played()).toEqual(['delete', 'undo']);
  });

  it('should not confirm an undo that failed', async () => {
    const { app, service } = await started();
    service.deleteItem = async () => async () => {
      throw new Error('network');
    };
    await app.discard(app.items[0]?.id ?? '');
    const toastId = app.toast?.id as NonNullable<typeof app.toast>['id'];
    await app.undo(toastId);
    expect(played()).toEqual(['delete']);
    expect(app.failure).not.toBeNull();
  });

  it('should not confirm an undo after the toast has gone', async () => {
    const { app } = await started();
    await app.undo('no-such-toast' as NonNullable<typeof app.toast>['id']);
    expect(played()).toEqual([]);
  });

  it('should stay silent when marking an item read, which is not a delete', async () => {
    const { app } = await started();
    await app.markRead(app.items[0]?.id ?? '');
    expect(played()).toEqual([]);
  });
});
