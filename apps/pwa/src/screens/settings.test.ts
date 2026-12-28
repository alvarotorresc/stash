import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIREFOX_EXTENSION_URL } from '../lib/extension';
import { setFeedbackSettings, unlockFeedback } from '../lib/feedback';
import { renderApp } from '../test-utils';

vi.mock('../lib/feedback', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/feedback')>()),
  unlockFeedback: vi.fn(),
}));

describe('Settings', () => {
  it('should show the account and how long the device remembers it', async () => {
    await renderApp('#/ajustes');

    expect(screen.getByText('maria@ejemplo.com')).toBeTruthy();
    expect(screen.getByText(/te recuerda hasta el 5 dic/)).toBeTruthy();
  });

  it('should open categories', async () => {
    const { app } = await renderApp('#/ajustes');

    expect(screen.queryByRole('button', { name: /Etiquetas/ })).toBeNull();
    await fireEvent.click(await screen.findByRole('button', { name: /Categorías 7/ }));
    expect(app.router.route.name).toBe('categories');
  });

  it('should export everything as a file', async () => {
    const createObjectURL = vi.fn(() => 'blob:stash');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await renderApp('#/ajustes');

    await fireEvent.click(screen.getByRole('button', { name: /Exportar todo/ }));

    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(createObjectURL).toHaveBeenCalledOnce();
    click.mockRestore();
  });

  it('should say when the export fails', async () => {
    const { service } = await renderApp('#/ajustes');
    service.exportAll = () => Promise.reject(new Error('no'));

    await fireEvent.click(screen.getByRole('button', { name: /Exportar todo/ }));

    expect(await screen.findByText(/No se ha podido preparar el archivo/)).toBeTruthy();
  });

  describe('extension', () => {
    afterEach(() => vi.restoreAllMocks());

    it('should open the signed extension on desktop Firefox', async () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
        'Mozilla/5.0 (X11; Linux x86_64; rv:158.0) Gecko/20100101 Firefox/158.0',
      );
      const opened: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        opened.push(this.getAttribute('href') ?? '');
      });
      await renderApp('#/ajustes');

      await fireEvent.click(screen.getByRole('button', { name: /Instalar la extensión/ }));

      expect(opened).toEqual([FIREFOX_EXTENSION_URL]);
      // The file has to be there: a missing one would answer with the app's HTML.
      const files = Object.keys(import.meta.glob('../../public/extension/*.xpi'));
      expect(files).toEqual([`../../public${FIREFOX_EXTENSION_URL}`]);
    });

    it('should not offer it on other browsers', async () => {
      await renderApp('#/ajustes');

      expect(screen.queryByRole('button', { name: /Instalar la extensión/ })).toBeNull();
    });
  });

  describe('discarded in the previous version', () => {
    const OLD = [
      { url: 'https://a.example/', title: 'A', source: 'web' as const, tags: [] },
      { url: 'https://b.example/', title: 'B', source: 'web' as const, tags: ['cocina'] },
    ];

    it('should not show the block when none are left', async () => {
      await renderApp('#/ajustes', { discarded: [] });

      expect(screen.queryByText(/de la versión anterior/)).toBeNull();
    });

    it('should say how many there are', async () => {
      await renderApp('#/ajustes', { discarded: OLD });

      expect(
        await screen.findByText('Tienes 2 guardados descartados de la versión anterior.'),
      ).toBeTruthy();
    });

    it('should use the singular for one', async () => {
      await renderApp('#/ajustes', { discarded: OLD.slice(0, 1) });

      expect(
        await screen.findByText('Tienes 1 guardado descartado de la versión anterior.'),
      ).toBeTruthy();
    });

    it('should export only those as a file', async () => {
      const blobs: Blob[] = [];
      const createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:old';
      });
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      await renderApp('#/ajustes', { discarded: OLD });

      await fireEvent.click(
        await screen.findByRole('button', { name: /^Exportar Un archivo solo/ }),
      );

      await waitFor(() => expect(click).toHaveBeenCalledOnce());
      const data = JSON.parse(await (blobs[0] as Blob).text()) as {
        discarded: { url: string }[];
        items?: unknown;
      };
      expect(data.discarded.map((entry) => entry.url)).toEqual(OLD.map((entry) => entry.url));
      expect(data.items).toBeUndefined();
      click.mockRestore();
    });

    it('should say when the export fails', async () => {
      const { service } = await renderApp('#/ajustes', { discarded: OLD });
      service.exportDiscarded = () => Promise.reject(new Error('no'));

      await fireEvent.click(
        await screen.findByRole('button', { name: /^Exportar Un archivo solo/ }),
      );

      expect(await screen.findByText(/No se ha podido preparar el archivo/)).toBeTruthy();
    });

    it('should ask with the count and delete them only after confirming', async () => {
      const { service } = await renderApp('#/ajustes', { discarded: OLD });
      const remove = vi.spyOn(service, 'deleteDiscarded');

      await fireEvent.click(
        await screen.findByRole('button', { name: /^Borrar Pide confirmación/ }),
      );
      const dialog = screen.getByRole('dialog', { name: 'Borrar descartados' });
      expect(within(dialog).getByText(/Se borran 2 guardados descartados/)).toBeTruthy();
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(remove).not.toHaveBeenCalled();

      await fireEvent.click(screen.getByRole('button', { name: /^Borrar Pide confirmación/ }));
      await fireEvent.click(
        within(screen.getByRole('dialog', { name: 'Borrar descartados' })).getByRole('button', {
          name: 'Borrar',
        }),
      );

      await waitFor(() => expect(remove).toHaveBeenCalledOnce());
      await waitFor(() => expect(screen.queryByText(/de la versión anterior/)).toBeNull());
      expect(await service.discardedCount()).toBe(0);
    });

    it('should keep them and say why when the delete fails', async () => {
      const { service } = await renderApp('#/ajustes', { discarded: OLD });
      service.deleteDiscarded = () => Promise.reject(new Error('no'));

      await fireEvent.click(
        await screen.findByRole('button', { name: /^Borrar Pide confirmación/ }),
      );
      await fireEvent.click(
        within(screen.getByRole('dialog', { name: 'Borrar descartados' })).getByRole('button', {
          name: 'Borrar',
        }),
      );

      expect(
        await screen.findByText('No se han podido borrar. Comprueba la conexión.'),
      ).toBeTruthy();
      expect(await service.discardedCount()).toBe(2);
    });
  });

  it('should sign out to the sign-in screen with the email filled in', async () => {
    const { app } = await renderApp('#/ajustes');

    await fireEvent.click(screen.getByRole('button', { name: /Cerrar sesión/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeTruthy();
    expect(app.session).toBeNull();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('maria@ejemplo.com');
  });

  it('should ask for the password before deleting the account', async () => {
    const { app } = await renderApp('#/ajustes');

    await fireEvent.click(screen.getByRole('button', { name: /Borrar cuenta/ }));
    const dialog = screen.getByRole('dialog', { name: 'Borrar la cuenta' });
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar cuenta' }));
    expect(within(dialog).getByText('Escribe tu contraseña para confirmar.')).toBeTruthy();

    await fireEvent.input(within(dialog).getByLabelText('Contraseña'), {
      target: { value: 'otra-cosa-123' },
    });
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar cuenta' }));
    expect(await within(dialog).findByText('La contraseña no es correcta.')).toBeTruthy();

    await fireEvent.input(within(dialog).getByLabelText('Contraseña'), {
      target: { value: 'calabaza-asada-2026' },
    });
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar cuenta' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Crea tu cuenta' })).toBeTruthy();
    expect(app.session).toBeNull();
  });

  it('should cancel deleting the account', async () => {
    await renderApp('#/ajustes');

    await fireEvent.click(screen.getByRole('button', { name: /Borrar cuenta/ }));
    const dialog = screen.getByRole('dialog', { name: 'Borrar la cuenta' }) as HTMLDialogElement;
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(dialog.open).toBe(false);
  });

  it('should not delete the account offline', async () => {
    await renderApp('#/ajustes', { online: false });

    await fireEvent.click(screen.getByRole('button', { name: /Borrar cuenta/ }));
    const dialog = screen.getByRole('dialog', { name: 'Borrar la cuenta' });
    await fireEvent.input(within(dialog).getByLabelText('Contraseña'), {
      target: { value: 'calabaza-asada-2026' },
    });
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Borrar cuenta' }));

    expect(await within(dialog).findByText(/Comprueba la conexión/)).toBeTruthy();
  });
});

describe('Settings sound and vibration switches', () => {
  beforeEach(() => {
    localStorage.clear();
    setFeedbackSettings({ sounds: false, vibration: true });
    vi.mocked(unlockFeedback).mockClear();
  });

  it('should start with sounds off and vibration on', async () => {
    await renderApp('#/ajustes');
    expect((screen.getByRole('checkbox', { name: 'Sonidos' }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect((screen.getByRole('checkbox', { name: 'Vibración' }) as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('should save each switch on this device', async () => {
    await renderApp('#/ajustes');
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Sonidos' }));
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Vibración' }));
    expect(JSON.parse(localStorage.getItem('stash.feedback') ?? '{}')).toEqual({
      sounds: true,
      vibration: false,
    });
  });

  it('should allow the audio when sounds are switched on, and not when off', async () => {
    await renderApp('#/ajustes');
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Sonidos' }));
    expect(unlockFeedback).toHaveBeenCalledOnce();
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Sonidos' }));
    expect(unlockFeedback).toHaveBeenCalledOnce();
  });

  it('should keep the saved choice when the screen opens again', async () => {
    setFeedbackSettings({ sounds: true, vibration: false });
    await renderApp('#/ajustes');
    expect((screen.getByRole('checkbox', { name: 'Sonidos' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByRole('checkbox', { name: 'Vibración' }) as HTMLInputElement).checked).toBe(
      false,
    );
  });
});
