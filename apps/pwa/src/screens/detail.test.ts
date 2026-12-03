import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedback } from '../lib/feedback';
import { ChangeError } from '../lib/service';
import { renderApp } from '../test-utils';

vi.mock('../lib/feedback', async (original) => ({
  ...(await original<typeof import('../lib/feedback')>()),
  feedback: vi.fn(),
  unlockFeedback: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(feedback).mockClear();
});

const flan = '#/ficha/item-flan';
const FLAN = 'Flan de huevo en cinco minutos, sin horno';

async function editTitle(value: string) {
  await fireEvent.click(await screen.findByRole('button', { name: 'Editar título' }));
  await fireEvent.input(screen.getByLabelText('Título'), { target: { value } });
}

describe('Detail screen', () => {
  it('should show the type, title, origin, summary with its line breaks and the category', async () => {
    await renderApp('#/ficha/item-tarta');

    expect(await screen.findByRole('heading', { level: 2 })).toBeTruthy();
    expect(screen.getByText('Reel')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Recetas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Categoría: Recetas › Postres/ })).toBeTruthy();
  });

  it('should not repeat the title taken from the caption at the start of the text', async () => {
    await renderApp(flan);

    const summary = await screen.findByText(/Ingredientes:/);
    expect(summary.textContent?.trimStart().startsWith('Ingredientes:')).toBe(true);
    expect(screen.getAllByText(FLAN)).toHaveLength(1);
  });

  it('should show the whole text when the title was typed by the user', async () => {
    const { service } = await renderApp(flan);
    await service.setTitle('item-flan', 'Postre fácil');

    const summary = await screen.findByText(/Ingredientes:/);
    await waitFor(() => expect(summary.textContent?.startsWith(FLAN)).toBe(true));
  });

  it('should keep the line breaks of the caption as plain text', async () => {
    await renderApp(flan);

    const summary = await screen.findByText(/Ingredientes:/);
    expect(summary.textContent).toContain('\n- 4 huevos\n');
    // Rendered as one text node in the block styled with pre-line: no markup inside.
    expect(summary.classList.contains('cap')).toBe(true);
    expect(summary.children).toHaveLength(0);
  });

  it('should never run or paint markup from the text of a link', async () => {
    const { service } = await renderApp('#/');
    const evil = 'Mira esto <script>window.hacked = 1</script>\n<img src=x onerror=alert(1)>\nfin';
    const original = service.getItem.bind(service);
    vi.spyOn(service, 'getItem').mockImplementation(async (id) => {
      const detail = await original(id);
      return detail && { ...detail, summary: evil };
    });
    window.location.hash = flan;

    const text = await screen.findByText(/Mira esto/);

    expect(text.textContent).toBe(evil);
    expect(document.querySelector('.cap script')).toBeNull();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect((window as unknown as { hacked?: number }).hacked).toBeUndefined();
  });

  it('should open the original in a new tab without handing over the opener', async () => {
    const { app } = await renderApp('#/ficha/item-via-verde');

    const link = await screen.findByRole('link', { name: /Abrir original/ });

    expect(link.getAttribute('href')).toBe(
      'https://rutasenbici.net/via-verde-del-aceite-jaen-alcaudete',
    );
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(app.item('item-via-verde')?.read).toBe(false);
  });

  it('should not offer a link that is not http as an address', async () => {
    const { service } = await renderApp('#/');
    const original = service.listItems.bind(service);
    vi.spyOn(service, 'listItems').mockImplementation(async () =>
      (await original()).map((item) =>
        item.id === 'item-flan' ? { ...item, url: 'javascript:alert(1)' } : item,
      ),
    );
    await service.setStarred('item-flan', false);
    window.location.hash = flan;

    await screen.findByRole('heading', { level: 2 });
    await waitFor(() => expect(screen.queryByRole('link', { name: /Abrir original/ })).toBeNull());
    expect(screen.getByRole('button', { name: /Abrir original/ })).toBeTruthy();
  });
});

describe('Detail title', () => {
  it('should edit the title and save it', async () => {
    const { app } = await renderApp(flan);

    await editTitle('Flan sin horno');
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(app.item('item-flan')?.customTitle).toBe('Flan sin horno'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Flan sin horno' })).toBeTruthy();
  });

  it('should cancel without changing anything', async () => {
    const { app } = await renderApp(flan);

    await editTitle('Otro');
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(app.item('item-flan')?.customTitle).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: FLAN })).toBeTruthy();
  });

  it('should cancel with Escape', async () => {
    await renderApp(flan);

    await editTitle('Otro');
    await fireEvent.keyDown(screen.getByLabelText('Título'), { key: 'Escape' });

    expect(screen.queryByLabelText('Título')).toBeNull();
  });

  it('should close without asking the service when the title did not change', async () => {
    const { service } = await renderApp(flan);
    const set = vi.spyOn(service, 'setTitle');

    await editTitle(FLAN);
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(set).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Título')).toBeNull();
  });

  it('should go back to the extracted title with setTitle(null)', async () => {
    const { app, service } = await renderApp(flan);
    await service.setTitle('item-flan', 'Mío');
    const set = vi.spyOn(service, 'setTitle');

    await fireEvent.click(await screen.findByRole('button', { name: 'Editar título' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Volver al título original' }));

    await waitFor(() => expect(app.item('item-flan')?.customTitle).toBeNull());
    expect(set).toHaveBeenCalledWith('item-flan', null);
    expect(await screen.findByRole('heading', { level: 2, name: FLAN })).toBeTruthy();
  });

  it('should not offer the original title when none was typed', async () => {
    await renderApp(flan);

    await fireEvent.click(await screen.findByRole('button', { name: 'Editar título' }));

    expect(screen.queryByRole('button', { name: 'Volver al título original' })).toBeNull();
  });

  it('should clear the title when it is saved empty', async () => {
    const { service } = await renderApp(flan);
    await service.setTitle('item-flan', 'Mío');
    const set = vi.spyOn(service, 'setTitle');

    await editTitle('   ');
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(set).toHaveBeenCalledWith('item-flan', null));
  });

  it('should keep the field and say why when saving fails', async () => {
    const { service } = await renderApp(flan);
    vi.spyOn(service, 'setTitle').mockRejectedValueOnce(new ChangeError('failed'));

    await editTitle('No se guarda');
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect((await screen.findAllByRole('alert'))[0]?.textContent).toMatch(/No se ha podido/);
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('No se guarda');
  });
});

describe('Detail note', () => {
  it('should save the note and show it as saved', async () => {
    const { app } = await renderApp(flan);
    const note = await screen.findByLabelText('Nota propia');

    await fireEvent.input(note, { target: { value: 'Molde de 20 cm' } });
    expect(screen.getByText('Sin guardar')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar nota' }));

    await waitFor(() => expect(app.item('item-flan')?.note).toBe('Molde de 20 cm'));
    await waitFor(() => expect(screen.queryByText('Sin guardar')).toBeNull());
    expect((screen.getByLabelText('Nota propia') as HTMLTextAreaElement).value).toBe(
      'Molde de 20 cm',
    );
  });

  it('should keep what was typed when the network fails', async () => {
    const { app, service } = await renderApp(flan);
    vi.spyOn(service, 'setNote').mockRejectedValueOnce(new ChangeError('offline'));
    const note = await screen.findByLabelText('Nota propia');

    await fireEvent.input(note, { target: { value: 'No quiero perder esto' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar nota' }));

    expect(await screen.findByText(/Tu texto sigue aquí/)).toBeTruthy();
    expect((screen.getByLabelText('Nota propia') as HTMLTextAreaElement).value).toBe(
      'No quiero perder esto',
    );
    expect(app.item('item-flan')?.note).toBe('');
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar nota' }));
    await waitFor(() => expect(app.item('item-flan')?.note).toBe('No quiero perder esto'));
  });

  it('should keep the draft while the list refreshes', async () => {
    const { service } = await renderApp(flan);
    const note = await screen.findByLabelText('Nota propia');

    await fireEvent.input(note, { target: { value: 'Borrador' } });
    await service.setStarred('item-flan', true);

    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Importante' }).getAttribute('aria-checked')).toBe(
        'true',
      ),
    );
    expect((screen.getByLabelText('Nota propia') as HTMLTextAreaElement).value).toBe('Borrador');
  });

  it('should not lose the note offline and say why it cannot be saved', async () => {
    await renderApp(flan, { online: false });
    const note = await screen.findByLabelText('Nota propia');

    await fireEvent.input(note, { target: { value: 'Sin red' } });

    expect(screen.getByText(/Sin conexión: tu texto se queda aquí/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar nota' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect((screen.getByLabelText('Nota propia') as HTMLTextAreaElement).value).toBe('Sin red');
  });
});

describe('Detail actions', () => {
  it('should change the category from the sheet, including a subcategory', async () => {
    const { app } = await renderApp('#/ficha/item-via-verde');

    await fireEvent.click(await screen.findByRole('button', { name: /Categoría: En la Bandeja/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Postres/ }));

    await waitFor(() => expect(app.item('item-via-verde')?.categoryId).toBe('sub-postres'));
    expect(await screen.findByRole('button', { name: /Recetas › Postres/ })).toBeTruthy();
  });

  it('should send it back to the inbox from the sheet', async () => {
    const { app } = await renderApp('#/ficha/item-despensa');

    await fireEvent.click(await screen.findByRole('button', { name: /Categoría: Casa/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Colocar guardado' });
    await fireEvent.click(within(sheet).getByRole('button', { name: /^Bandeja/ }));

    await waitFor(() => expect(app.item('item-despensa')?.categoryId).toBeNull());
  });

  it('should switch important and seen', async () => {
    const { app } = await renderApp('#/ficha/item-via-verde');
    const star = await screen.findByRole('switch', { name: 'Importante' });
    const seen = screen.getByRole('switch', { name: 'Visto' });
    expect(star.getAttribute('aria-checked')).toBe('false');

    await fireEvent.click(star);
    await waitFor(() => expect(app.item('item-via-verde')?.starred).toBe(true));
    await fireEvent.click(seen);
    await waitFor(() => expect(app.item('item-via-verde')?.read).toBe(true));
    await fireEvent.click(seen);
    await waitFor(() => expect(app.item('item-via-verde')?.read).toBe(false));
  });

  it('should pop the star when it turns on and not with reduced motion', async () => {
    await renderApp('#/ficha/item-via-verde');
    const star = await screen.findByRole('switch', { name: 'Importante' });

    await fireEvent.click(star);
    expect(star.querySelector('.popping')).not.toBeNull();
    await fireEvent.animationEnd(star);
    expect(star.querySelector('.popping')).toBeNull();
    await fireEvent.click(star);
    expect(star.querySelector('.popping')).toBeNull();
  });

  it('should not pop the star with reduced motion', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({ matches: query.includes('reduce'), media: query }) as MediaQueryList) as typeof original;
    try {
      await renderApp('#/ficha/item-via-verde');
      const star = await screen.findByRole('switch', { name: 'Importante' });

      await fireEvent.click(star);

      expect(star.querySelector('.popping')).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it('should delete from the header menu and bring it back with Deshacer', async () => {
    const { app } = await renderApp('#/todo');
    await fireEvent.click(screen.getByText('Cómo organizar la despensa para no tirar comida'));
    await fireEvent.click(await screen.findByRole('button', { name: 'Más acciones' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Borrar' }));

    await waitFor(() => expect(app.item('item-despensa')).toBeUndefined());
    await waitFor(() => expect(app.router.route.name).toBe('all'));
    expect(await screen.findByText('Borrado')).toBeTruthy();
    await fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    await waitFor(() => expect(app.item('item-despensa')).toBeDefined());
  });

  it('should close the menu with Escape and with a tap outside', async () => {
    await renderApp(flan);
    const more = await screen.findByRole('button', { name: 'Más acciones' });

    await fireEvent.click(more);
    await fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    await fireEvent.click(more);
    await fireEvent.click(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('should go back from the arrow', async () => {
    const { app } = await renderApp(flan);

    await fireEvent.click(await screen.findByRole('button', { name: 'Volver' }));

    await waitFor(() => expect(app.router.route.name).toBe('inbox'));
  });

  it('should stay on the item when deleting fails', async () => {
    const { app, service } = await renderApp(flan);
    vi.spyOn(service, 'deleteItem').mockRejectedValueOnce(new ChangeError('failed'));

    await fireEvent.click(await screen.findByRole('button', { name: 'Más acciones' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Borrar' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(app.router.route.name).toBe('item');
    expect(screen.getByRole('heading', { level: 2, name: FLAN })).toBeTruthy();
  });
});

describe('Detail states', () => {
  it('should say so when the item is gone', async () => {
    await renderApp('#/ficha/no-existe');

    expect(await screen.findByText('Este guardado ya no está')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Volver', hidden: false }));
  });

  it('should show a loading state, not "ya no está", while the data arrives', async () => {
    await renderApp(flan, { latency: 30 }, { waitForData: false });

    expect(screen.getByText('Cargando la ficha')).toBeTruthy();
    expect(screen.queryByText('Este guardado ya no está')).toBeNull();
    expect(await screen.findByRole('heading', { level: 2, name: FLAN })).toBeTruthy();
  });

  it('should explain a link that could not be read and let the title be typed', async () => {
    const { service, app } = await renderApp('#/');
    const original = service.listItems.bind(service);
    vi.spyOn(service, 'listItems').mockImplementation(async () =>
      (await original()).map((item) =>
        item.id === 'item-flan'
          ? { ...item, status: 'unreadable' as const, title: item.url, description: '' }
          : item,
      ),
    );
    await app.refresh();
    window.location.hash = flan;

    expect(await screen.findByText('No se pudo leer este enlace')).toBeTruthy();
    expect(screen.getByText('Enlace')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir original/ })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Poner un título' }));
    expect(screen.getByLabelText('Título')).toBeTruthy();
  });

  it('should tell a queued item will be read later', async () => {
    await renderApp('#/ficha/item-cola');

    expect(await screen.findByText(/Se subirá y se leerá/)).toBeTruthy();
  });

  it('should disable editing offline and say why', async () => {
    await renderApp(flan, { online: false });

    expect(await screen.findByText(/Para cambiar algo hace falta red/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar título' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('switch', { name: 'Visto' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Categoría:/ }).hasAttribute('disabled')).toBe(true);
    await fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }));
    expect(screen.getByText('Sin conexión: borrar necesita red.')).toBeTruthy();
  });

  it('should show the image when the item has one', async () => {
    const { service, app } = await renderApp('#/');
    const original = service.listItems.bind(service);
    vi.spyOn(service, 'listItems').mockImplementation(async () =>
      (await original()).map((item) =>
        item.id === 'item-flan'
          ? { ...item, thumbnail: { ...item.thumbnail, src: 'blob:x' } }
          : item,
      ),
    );
    await app.refresh();
    window.location.hash = flan;

    await screen.findByRole('heading', { level: 2 });
    expect(document.querySelector('.hero img')?.getAttribute('src')).toBe('blob:x');
  });

  it('should offer to retry when the data could not be loaded', async () => {
    const { app } = await renderApp('#/');
    app.loadFailed = true;
    window.location.hash = '#/ficha/zzz';

    await fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(app.loadFailed).toBe(false));
  });
});

describe('Place sheet from the detail', () => {
  async function openSheet(hash = '#/ficha/item-via-verde') {
    const result = await renderApp(hash);
    await fireEvent.click(await screen.findByRole('button', { name: /Categoría:/ }));
    return { ...result, sheet: await screen.findByRole('dialog', { name: 'Colocar guardado' }) };
  }

  it('should create a subcategory in a category and place the item in it', async () => {
    const { app, sheet } = await openSheet();

    await fireEvent.click(
      within(within(sheet).getByRole('region', { name: 'Recetas' })).getByRole('button', {
        name: /Nueva/,
      }),
    );
    await fireEvent.input(within(sheet).getByLabelText('Nueva subcategoría en Recetas'), {
      target: { value: 'Sopas' },
    });
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Crear y colocar' }));

    await waitFor(() =>
      expect(app.categoryPath(app.item('item-via-verde')?.categoryId ?? null)).toBe(
        'Recetas › Sopas',
      ),
    );
  });

  it('should ignore an empty name', async () => {
    const { app, sheet } = await openSheet();

    await fireEvent.click(
      within(within(sheet).getByRole('region', { name: 'Recetas' })).getByRole('button', {
        name: /Nueva/,
      }),
    );
    await fireEvent.click(within(sheet).getByRole('button', { name: 'Crear y colocar' }));

    expect(app.item('item-via-verde')?.categoryId).toBeNull();
  });

  it('should offer recent destinations', async () => {
    const { app, sheet } = await openSheet();
    await app.place('item-flan', 'cat-viajes');

    expect(await within(sheet).findByText('Usadas hace poco')).toBeTruthy();
  });

  it('should not offer the inbox for an item that is already in it', async () => {
    const { sheet } = await openSheet();

    expect(within(sheet).queryByRole('button', { name: /^Bandeja/ })).toBeNull();
  });

  it('should close the sheet once the item is placed', async () => {
    const { app, sheet } = await openSheet();

    await fireEvent.click(within(sheet).getByRole('button', { name: /^Postres/ }));

    await waitFor(() => expect(app.sheet).toBeNull());
  });

  describe('a link that could not be read', () => {
    const UNREAD = 'https://sin-lectura.example.com/receta';

    /** Saves a link the mock cannot read and opens its detail. */
    async function open(url = UNREAD, options: Parameters<typeof renderApp>[1] = {}) {
      const rendered = await renderApp('#/', options);
      const saved = await rendered.service.save(url);
      await rendered.app.refresh();
      window.location.hash = `#/ficha/${saved.id}`;
      await screen.findByText('No se pudo leer este enlace');
      return { ...rendered, id: saved.id };
    }

    it('should read it again and update the item, keeping the title and the note', async () => {
      const { service, app, id } = await open();
      await service.setTitle(id, 'Mi receta');
      await service.setNote(id, 'para el domingo');
      await app.refresh();

      await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      await waitFor(() => expect(screen.queryByText('No se pudo leer este enlace')).toBeNull());
      expect(app.item(id)?.status).toBe('ready');
      expect(await screen.findByText('Vista previa de la página guardada.')).toBeTruthy();
      expect((await service.getItem(id))?.title).toBe('Mi receta');
      expect((await service.getItem(id))?.note).toBe('para el domingo');
    });

    it('should show Leyendo el enlace… while it waits, with the button unavailable', async () => {
      const { service } = await open();
      let finish: (found: boolean) => void = () => {};
      vi.spyOn(service, 'retryExtraction').mockImplementation(
        () => new Promise<boolean>((resolve) => (finish = resolve)),
      );

      await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Leyendo el enlace…')).toBeTruthy();
      const button = screen.getByRole('button', { name: 'Reintentar' });
      expect(button.getAttribute('aria-disabled')).toBe('true');
      await fireEvent.click(button);
      expect(service.retryExtraction).toHaveBeenCalledTimes(1);
      finish(false);
      expect(await screen.findByText('Sigue sin poder leerse')).toBeTruthy();
    });

    it('should say Sigue sin poder leerse when it gives nothing, and allow another try', async () => {
      const { service } = await open('https://sin-lectura.example.com/siempre');

      await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Sigue sin poder leerse')).toBeTruthy();
      const button = screen.getByRole('button', { name: 'Reintentar' });
      expect(button.getAttribute('aria-disabled')).toBeNull();
      vi.spyOn(service, 'retryExtraction').mockResolvedValue(true);
      await fireEvent.click(button);
      await waitFor(() => expect(service.retryExtraction).toHaveBeenCalledTimes(1));
    });

    it('should say the same when asking fails', async () => {
      const { service } = await open();
      vi.spyOn(service, 'retryExtraction').mockRejectedValue(new ChangeError('failed'));

      await fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Sigue sin poder leerse')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Reintentar' }).getAttribute('aria-disabled')).toBe(
        null,
      );
    });

    it('should not ask without connection and show the button unavailable', async () => {
      const { service, app } = await renderApp('#/', { online: false });
      const original = service.listItems.bind(service);
      vi.spyOn(service, 'listItems').mockImplementation(async () =>
        (await original()).map((item) =>
          item.id === 'item-flan' ? { ...item, status: 'unreadable' as const } : item,
        ),
      );
      await app.refresh();
      window.location.hash = flan;
      await screen.findByText('No se pudo leer este enlace');
      const ask = vi.spyOn(service, 'retryExtraction');

      const button = screen.getByRole('button', { name: 'Reintentar' });
      await fireEvent.click(button);

      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(ask).not.toHaveBeenCalled();
    });

    it('should not show it for a link that was read', async () => {
      await renderApp(flan);

      expect(await screen.findByRole('heading', { level: 2, name: FLAN })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    });
  });
});
