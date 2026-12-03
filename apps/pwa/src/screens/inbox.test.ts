import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.svelte';
import { AppState } from '../lib/app.svelte';
import { feedback } from '../lib/feedback';
import { createMockService } from '../lib/mock/mockService';
import { NOW, renderApp } from '../test-utils';
import { cardIn, cardOut, digit } from './inbox/motion';

vi.mock('../lib/feedback', async (original) => ({
  ...(await original<typeof import('../lib/feedback')>()),
  feedback: vi.fn(),
  unlockFeedback: vi.fn(),
}));

const FLAN = 'Flan de huevo en cinco minutos, sin horno';
const VIA = 'Vía Verde del Aceite: tramo de Jaén a Alcaudete en bici';
const COLA = 'reddit.com/r/Madrid/comments/1h2kmnop/mercadillos_de_navidad';

beforeEach(() => {
  localStorage.clear();
  vi.mocked(feedback).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function oneByOne() {
  const result = await renderApp('#/');
  await fireEvent.click(screen.getByRole('button', { name: /De uno en uno/ }));
  return result;
}

const cardTitle = () => document.querySelector('.swap h2')?.textContent;

describe('Inbox list', () => {
  it('should list what has no category, newest first, each with Colocar', async () => {
    await renderApp('#/');

    const list = screen.getByRole('list', { name: 'Por colocar' });
    expect(within(list).getAllByRole('button', { name: /^Colocar/ })).toHaveLength(3);
    expect(within(list).getByText(FLAN)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lista/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('should place from the sheet, offer Deshacer and bring it back with it', async () => {
    const { app } = await renderApp('#/');
    const card = screen.getByText(FLAN).closest('li') as HTMLElement;

    await fireEvent.click(within(card).getByRole('button', { name: /^Colocar/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Postres/ }));

    await waitFor(() => expect(app.item('item-flan')?.categoryId).toBe('sub-postres'));
    expect(await screen.findByText('Colocado en Recetas › Postres')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-flan')?.categoryId).toBeNull());
  });

  it('should place into a whole category from its heading', async () => {
    const { app } = await renderApp('#/');
    await fireEvent.click(screen.getAllByRole('button', { name: /^Colocar/ })[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });

    await fireEvent.click(within(sheet).getByRole('button', { name: /^Casa/ }));

    await waitFor(() => expect(app.item('item-cola')?.categoryId).toBe('cat-casa'));
  });

  it('should offer the places used lately first in the sheet', async () => {
    const { app } = await renderApp('#/');
    await app.place('item-flan', 'sub-pasta');
    await fireEvent.click(screen.getAllByRole('button', { name: /^Colocar/ })[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });

    expect(within(sheet).getByText('Usadas hace poco')).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Recetas, Pasta' })).toBeTruthy();
  });

  it('should create a subcategory from the sheet and place there', async () => {
    const { app } = await renderApp('#/');
    await fireEvent.click(screen.getAllByRole('button', { name: /^Colocar/ })[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    const shelf = within(sheet).getByRole('region', { name: 'Viajes' });

    await fireEvent.click(within(shelf).getByRole('button', { name: /Nueva/ }));
    await fireEvent.input(within(shelf).getByLabelText('Nueva subcategoría en Viajes'), {
      target: { value: 'Rutas' },
    });
    await fireEvent.click(within(shelf).getByRole('button', { name: 'Crear y colocar' }));

    await waitFor(() => {
      const created = app.categories.find((c) => c.name === 'Rutas');
      expect(created?.parentId).toBe('cat-viajes');
      expect(app.item('item-cola')?.categoryId).toBe(created?.id);
    });
  });

  it('should ignore an empty name when creating', async () => {
    const { app } = await renderApp('#/');
    const before = app.categories.length;
    await fireEvent.click(screen.getAllByRole('button', { name: /^Colocar/ })[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    const shelf = within(sheet).getByRole('region', { name: 'Viajes' });
    await fireEvent.click(within(shelf).getByRole('button', { name: /Nueva/ }));

    await fireEvent.click(within(shelf).getByRole('button', { name: 'Crear y colocar' }));

    expect(app.categories).toHaveLength(before);
    await fireEvent.click(within(shelf).getByRole('button', { name: /Nueva/ }));
    expect(within(shelf).queryByLabelText('Nueva subcategoría en Viajes')).toBeNull();
  });

  it('should close the sheet without placing anything', async () => {
    const { app } = await renderApp('#/');
    await fireEvent.click(screen.getAllByRole('button', { name: /^Colocar/ })[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });

    await fireEvent.keyDown(sheet, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(app.item('item-cola')?.categoryId).toBeNull();
  });
});

describe('Inbox one by one', () => {
  it('should remember the way it is shown', async () => {
    await oneByOne();

    expect(localStorage.getItem('stash.inbox-mode')).toBe('one');
    expect(screen.queryByRole('list', { name: 'Por colocar' })).toBeNull();
  });

  it('should start in this mode when it was the last one used', async () => {
    localStorage.setItem('stash.inbox-mode', 'one');
    await renderApp('#/');

    expect(screen.getByRole('button', { name: /De uno en uno/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(cardTitle()).toBe(COLA);
  });

  it('should go back to the list', async () => {
    await oneByOne();

    await fireEvent.click(screen.getByRole('button', { name: /^Lista/ }));

    expect(screen.getByRole('list', { name: 'Por colocar' })).toBeTruthy();
  });

  it('should show the first card and the places below it', async () => {
    await oneByOne();

    expect(cardTitle()).toBe(COLA);
    expect(screen.getByText('Colocar en')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Otra/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saltar' })).toBeTruthy();
  });

  it('should place with one tap, move to the next and count down', async () => {
    const { app } = await oneByOne();

    await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));

    await waitFor(() => expect(app.item('item-cola')?.categoryId).toBe('cat-casa'));
    await waitFor(() => expect(cardTitle()).toBe(VIA));
    expect(await screen.findByText('2 por colocar')).toBeTruthy();
    expect(await screen.findByText('Colocado en Casa')).toBeTruthy();
    expect(vi.mocked(feedback).mock.calls).toEqual([['place', { step: 0 }]]);
  });

  it('should show the parent above a subcategory destination', async () => {
    await oneByOne();

    const button = screen.getByRole('button', { name: /Postres/ });

    expect(within(button).getByText('Recetas')).toBeTruthy();
  });

  it('should ignore taps while the card changes', async () => {
    const { app } = await oneByOne();

    await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Trabajo' }));

    await waitFor(() => expect(app.item('item-cola')?.categoryId).toBe('cat-casa'));
    expect(app.item('item-via-verde')?.categoryId).toBeNull();
  });

  it('should undo and show the card again', async () => {
    const { app } = await oneByOne();
    await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));
    await waitFor(() => expect(cardTitle()).toBe(VIA));

    await fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(app.item('item-cola')?.categoryId).toBeNull());
    await waitFor(() => expect(cardTitle()).toBe(COLA));
  });

  it('should send a skipped card to the end', async () => {
    await oneByOne();

    await fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    await waitFor(() => expect(cardTitle()).toBe(VIA));
    await fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    await waitFor(() => expect(cardTitle()).toBe(FLAN));
    await fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));

    await waitFor(() => expect(cardTitle()).toBe(COLA));
    expect(screen.getByText('3 por colocar')).toBeTruthy();
  });

  it('should not skip the only card left', async () => {
    const { app } = await oneByOne();
    await app.place('item-cola', 'cat-casa');
    await app.place('item-via-verde', 'cat-casa');
    await waitFor(() => expect(cardTitle()).toBe(FLAN));

    const skip = screen.getByRole('button', { name: 'Saltar' }) as HTMLButtonElement;

    expect(skip.disabled).toBe(true);
  });

  it('should open the full sheet with Otra and place there', async () => {
    const { app } = await oneByOne();

    await fireEvent.click(screen.getByRole('button', { name: /Otra/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Viajes/ }));

    await waitFor(() => expect(app.item('item-cola')?.categoryId).toBe('cat-viajes'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(cardTitle()).toBe(VIA));
  });

  it('should show the moment when the last one is placed, and skip it with a tap', async () => {
    await oneByOne();

    for (const next of [VIA, FLAN]) {
      await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));
      await waitFor(() => expect(cardTitle()).toBe(next));
      await new Promise((resolve) => setTimeout(resolve, 260));
    }
    await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));

    const title = await screen.findByText('Todo colocado');
    expect(screen.getByText('0 por colocar')).toBeTruthy();
    await waitFor(() => expect(vi.mocked(feedback).mock.calls.at(-1)).toEqual(['inboxEmpty']));
    const moment = title.closest('.empty') as HTMLElement;
    expect(moment.classList.contains('go')).toBe(true);
    await fireEvent.click(moment);
    expect(moment.classList.contains('go')).toBe(false);
    expect(screen.queryByRole('button', { name: 'Saltar' })).toBeNull();
  });

  it('should open the original from the big card', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    localStorage.setItem('stash.inbox-mode', 'one');
    const { app } = await renderApp('#/');
    await app.place('item-cola', 'cat-casa');
    await waitFor(() => expect(cardTitle()).toBe(VIA));

    await fireEvent.click(screen.getByRole('button', { name: `Abrir el original: ${VIA}` }));

    expect(open).toHaveBeenCalledWith(
      expect.stringContaining('rutasenbici'),
      '_blank',
      'noopener,noreferrer',
    );
    open.mockRestore();
  });

  it('should explain a first time without categories and offer to create one', async () => {
    localStorage.setItem('stash.inbox-mode', 'one');
    const service = createMockService({ online: true, now: () => NOW });
    for (const category of (await service.listCategories()).filter((c) => !c.parentId)) {
      await service.deleteCategory(category.id);
    }
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    expect(await screen.findByText('Todavía no hay categorías')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Crear categoría/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.input(within(sheet).getByLabelText('Nombre de la categoría'), {
      target: { value: 'Lecturas' },
    });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Crear y colocar' }));

    await waitFor(() => {
      const created = app.categories.find((c) => c.name === 'Lecturas');
      expect(app.item('item-cola')?.categoryId).toBe(created?.id);
    });
  });
});

describe('Inbox states', () => {
  it('should say everything is placed when the inbox is empty from the start', async () => {
    const service = createMockService({ online: true, now: () => NOW });
    for (const item of await service.listItems()) {
      if (!item.categoryId) await service.place(item.id, 'cat-casa');
    }
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    expect(await screen.findByText('Todo colocado')).toBeTruthy();
    expect(screen.getByText('Lo que compartas sin categoría aparecerá aquí.')).toBeTruthy();
  });

  it('should show the opening screen while the first load runs', async () => {
    history.replaceState(null, '', '/#/');
    const service = createMockService({ online: true, now: () => NOW, latency: 30 });
    const app = new AppState(service);
    render(App, { app });

    expect(await screen.findByText('Abriendo tu cajón')).toBeTruthy();
    expect(await screen.findByText(FLAN)).toBeTruthy();
    expect(screen.queryByText('Abriendo tu cajón')).toBeNull();
  });

  it('should show the global notice when there is no connection and fold it when it returns', async () => {
    const { service } = await renderApp('#/', { online: false });

    const notice = screen.getByText('Sin conexión').closest('.fold') as HTMLElement;
    expect(notice.classList.contains('open')).toBe(true);
    expect(screen.getByText('Lo que guardes se subirá al volver.')).toBeTruthy();
    // What was saved stays in the list, marked as queued.
    expect(screen.getByText('En cola')).toBeTruthy();
    expect(service.isOnline()).toBe(false);
  });

  it('should not show the notice with a connection', async () => {
    await renderApp('#/');

    const notice = screen.getByText('Sin conexión').closest('.fold') as HTMLElement;
    expect(notice.classList.contains('open')).toBe(false);
  });

  it('should say a queued link will be read when it comes back', async () => {
    await renderApp('#/');

    const card = screen.getByText(COLA).closest('li') as HTMLElement;

    expect(within(card).getByText('Sin conexión. Se subirá y se leerá al volver.')).toBeTruthy();
  });

  it('should say an unreadable link could not be read, on the card', async () => {
    const service = createMockService({ online: true, now: () => NOW });
    const original = service.listItems.bind(service);
    service.listItems = async () =>
      (await original()).map((item) =>
        item.id === 'item-cola' ? { ...item, queued: false, status: 'unreadable' as const } : item,
      );
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    const card = (await screen.findByText(COLA)).closest('li') as HTMLElement;

    expect(
      within(card).getByText('No se pudo leer el enlace. Puedes ponerle un título tú.'),
    ).toBeTruthy();
    expect(within(card).getByText('Enlace')).toBeTruthy();
  });

  it('should say the load failed and let the user try again', async () => {
    const service = createMockService({ online: true, now: () => NOW });
    const original = service.listItems.bind(service);
    let fail = true;
    service.listItems = async () => {
      if (fail) throw new Error('down');
      return original();
    };
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    expect(await screen.findByText('No se han podido cargar tus guardados')).toBeTruthy();
    fail = false;
    await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(FLAN)).toBeTruthy();
  });

  it('should show the saved image in the big card when there is one', async () => {
    localStorage.setItem('stash.inbox-mode', 'one');
    const service = createMockService({ online: true, now: () => NOW });
    const original = service.listItems.bind(service);
    service.listItems = async () =>
      (await original()).map((item) =>
        item.id === 'item-cola'
          ? {
              ...item,
              queued: false,
              status: 'ready' as const,
              thumbnail: { src: 'blob:x', tone: 1 as const },
            }
          : item,
      );
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    await screen.findByText('3 por colocar');

    expect(document.querySelector('.photo img')?.getAttribute('src')).toBe('blob:x');
  });

  it('should say it in the big card too', async () => {
    localStorage.setItem('stash.inbox-mode', 'one');
    const service = createMockService({ online: true, now: () => NOW });
    const original = service.listItems.bind(service);
    service.listItems = async () =>
      (await original()).map((item) =>
        item.id === 'item-cola' ? { ...item, queued: false, status: 'unreadable' as const } : item,
      );
    const app = new AppState(service);
    history.replaceState(null, '', '/#/');
    render(App, { app });

    expect(await screen.findByText(/No se pudo leer el enlace/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Abrir el original/ })).toBeNull();
  });
});

describe('Inbox motion', () => {
  const css = (config: { css?: (t: number, u: number) => string }, t: number) =>
    config.css?.(t, 1 - t) ?? '';
  const node = document.createElement('div');

  it('should fade the card out in 100 ms and the next one in in 140 ms after it', () => {
    expect(cardOut().duration).toBe(100);
    expect(cardIn()).toMatchObject({ duration: 140, delay: 100 });
    expect(css(cardOut(), 0.5)).toBe('opacity: 0.5');
    expect(css(cardIn(), 0.5)).not.toContain('transform');
  });

  it('should shift the digit by 4 px, up when it leaves and down when it comes', () => {
    expect(css(digit(node), 0)).toContain('translateY(4px)');
    expect(css(digit(node, { out: true }), 0)).toContain('translateY(-4px)');
  });

  it('should only fade, and faster, with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    expect(cardOut().duration).toBe(80);
    expect(cardIn()).toMatchObject({ duration: 120, delay: 80 });
    expect(css(digit(node), 0)).toContain('translateY(0px)');
  });
});
