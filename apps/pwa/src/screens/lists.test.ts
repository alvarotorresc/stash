import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { feedback } from '../lib/feedback';
import type { Item } from '../lib/service';
import { renderApp } from '../test-utils';
import {
  NO_FILTER,
  activeFilters,
  applyUnseen,
  baseItems,
  filtersPhrase,
  newlySeen,
  placedCount,
  signature,
} from './lists/filters';

vi.mock('../lib/feedback', async (original) => ({
  ...(await original<typeof import('../lib/feedback')>()),
  feedback: vi.fn(),
  unlockFeedback: vi.fn(),
}));

beforeEach(() => vi.mocked(feedback).mockClear());
afterEach(() => vi.restoreAllMocks());

const CALABAZA = 'Crema de calabaza asada con comino y yogur';
const TARTA = 'Tarta de queso al horno sin base';
const CARBONARA = 'Carbonara sin nata en diez minutos';

const list = () => screen.getByRole('list', { name: 'Guardados' });
const titles = () =>
  within(list())
    .getAllByRole('heading')
    .map((heading) => heading.textContent?.trim());
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Category screen', () => {
  it('should draw a list, with each card straight inside the list', async () => {
    await renderApp('#/categoria/cat-recetas');

    expect(list().classList.contains('photos')).toBe(false);
    expect(list().querySelector('li li')).toBeNull();
    expect(titles()[0]).toBe(TARTA);
  });

  it('should draw a two-column grid of photos when the category asks for it', async () => {
    const { service } = await renderApp('#/categoria/cat-recetas');
    await service.setCategoryView('cat-recetas', 'photos');

    await waitFor(() => expect(list().classList.contains('photos')).toBe(true));
    expect(list().querySelector('.card.grid')).not.toBeNull();
  });

  it('should say how many are saved and how many are unseen', async () => {
    await renderApp('#/categoria/cat-recetas');

    expect(screen.getByText('4 guardados')).toBeTruthy();
    expect(screen.getByText('2 sin ver')).toBeTruthy();
  });

  it('should narrow to a subcategory and count the unseen of the filtered list', async () => {
    await renderApp('#/categoria/cat-recetas');

    await press(/^Pasta/);

    expect(titles()).toEqual([CARBONARA]);
    expect(screen.getByText('Todo visto')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Pasta/, pressed: true })).toBeTruthy();
  });

  it('should open on the subcategory and the unseen of the route', async () => {
    await renderApp('#/categoria/cat-recetas/sub-postres?sin-ver');

    expect(titles()).toEqual([TARTA]);
    expect(screen.getByRole('button', { name: /^No vistos/, pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Postres/, pressed: true })).toBeTruthy();
  });

  it('should filter by each choice and by all of them together', async () => {
    await renderApp('#/categoria/cat-recetas');

    await press(/^No vistos/);
    expect(titles()).toEqual([TARTA, CALABAZA]);
    await press(/^No vistos/);

    await press('Importantes');
    expect(titles()).toEqual([TARTA]);
    await press('Importantes');

    await fireEvent.change(screen.getByRole('combobox', { name: 'Tipo' }), {
      target: { value: 'reel' },
    });
    expect(titles()).toEqual([TARTA, CALABAZA, CARBONARA]);

    await press(/^No vistos/);
    await press('Importantes');
    expect(titles()).toEqual([TARTA]);
    expect(screen.getByText('1 de 4 guardados')).toBeTruthy();
  });

  it('should keep a card marked as seen while only the unseen are shown', async () => {
    await renderApp('#/categoria/cat-recetas?sin-ver');
    expect(titles()).toEqual([TARTA, CALABAZA]);

    await press(`Visto: ${TARTA}`);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: `Visto: ${TARTA}`, pressed: true })).toBeTruthy(),
    );
    expect(titles()).toEqual([TARTA, CALABAZA]);

    await press(`Visto: ${TARTA}`);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: `Visto: ${TARTA}`, pressed: false })).toBeTruthy(),
    );
    expect(titles()).toEqual([TARTA, CALABAZA]);
  });

  it('should drop the card marked as seen once the filter changes', async () => {
    await renderApp('#/categoria/cat-recetas?sin-ver');
    await press(`Visto: ${CALABAZA}`);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: `Visto: ${CALABAZA}`, pressed: true }),
      ).toBeTruthy(),
    );

    await press('Importantes');
    await press('Importantes');

    expect(titles()).toEqual([TARTA]);
  });

  it('should explain a category with nothing in it, pointing to the inbox', async () => {
    const { service, app } = await renderApp('#/categorias');
    const created = await service.createCategory('Cocina de mercado');
    app.router.replace({ name: 'category', id: created.id });

    expect(await screen.findByText('Cocina de mercado está vacía')).toBeTruthy();
    expect(screen.getByText(/Ahora mismo hay 3 por colocar/)).toBeTruthy();
    await press('Abrir la Bandeja');
    expect(app.router.route.name).toBe('inbox');
  });

  it('should explain a subcategory with nothing in it and offer all of its category', async () => {
    const { service } = await renderApp('#/categoria/cat-recetas');
    const created = await service.createCategory('Cenas', 'cat-recetas');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Cenas/ })).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: /^Cenas/ }));

    expect(await screen.findByText('Cenas no tiene guardados')).toBeTruthy();
    expect(created.parentId).toBe('cat-recetas');
    await press('Ver los 4 de Recetas');
    expect(titles()).toHaveLength(4);
  });

  it('should say everything is seen and offer to show them all', async () => {
    await renderApp('#/categoria/cat-recetas/sub-pasta?sin-ver');

    expect(await screen.findByText('Todo visto', { selector: 'h2' })).toBeTruthy();
    expect(screen.getByText('No te queda nada sin ver en Pasta.')).toBeTruthy();
    await press('Ver los 1 guardados');
    expect(titles()).toEqual([CARBONARA]);
  });

  it('should say no saved item meets the filters, by how many are on', async () => {
    await renderApp('#/categoria/cat-recetas');

    await press('Importantes');
    await fireEvent.change(screen.getByRole('combobox', { name: 'Tipo' }), {
      target: { value: 'article' },
    });
    expect(screen.getByText('Ningún guardado de Recetas cumple los dos a la vez.')).toBeTruthy();

    await press(/^No vistos/);
    expect(screen.getByText('Ningún guardado de Recetas cumple los tres a la vez.')).toBeTruthy();
    expect(screen.getByText('0 de 4 guardados')).toBeTruthy();

    await press('Quitar filtros');
    expect(titles()).toHaveLength(4);
  });

  it('should open the detail from a card and the manager from the pencil', async () => {
    const { app } = await renderApp('#/categoria/cat-recetas');

    await press(TARTA);
    expect(app.router.route).toEqual({ name: 'item', id: 'item-tarta' });
    app.router.replace({ name: 'category', id: 'cat-recetas' });
    await fireEvent.click(await screen.findByRole('button', { name: 'Editar categoría' }));
    expect(app.router.route.name).toBe('manage');
  });

  it('should keep the bottom bar, with Categories active', async () => {
    const { app } = await renderApp('#/categoria/cat-recetas');

    expect(screen.getByRole('button', { name: /^Categorías/ }).getAttribute('aria-current')).toBe(
      'page',
    );
    await press(/^Todo/);
    expect(app.router.route.name).toBe('all');
  });
});

describe('All screen', () => {
  it('should show the totals and the five filters, with the category selector', async () => {
    await renderApp('#/todo');

    expect(screen.getByText('11 guardados')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Tipo' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Categoría' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^No vistos/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importantes' })).toBeTruthy();
  });

  it('should not repeat the title at the start of the description on the card', async () => {
    await renderApp('#/todo');

    expect(within(list()).getByText(/^Cuatro huevos, leche y caramelo/)).toBeTruthy();
    expect(within(list()).getAllByText(/Flan de huevo en cinco minutos/)).toHaveLength(1);
  });

  it('should search, bold what matched, count the results and clear the search', async () => {
    await renderApp('#/todo');
    const box = screen.getByRole('searchbox', { name: 'Buscar en todo' });

    await fireEvent.input(box, { target: { value: 'carbonara' } });

    await waitFor(() => expect(titles()).toEqual([CARBONARA]));
    expect(screen.getByText('1 resultado de 11')).toBeTruthy();
    expect(within(list()).getByText('Carbonara', { selector: 'b' })).toBeTruthy();

    await press('Borrar búsqueda');
    await waitFor(() => expect(titles()).toHaveLength(11));
    expect((box as HTMLInputElement).value).toBe('');
  });

  it('should filter by category, by subcategory and with the other filters', async () => {
    await renderApp('#/todo');
    const category = screen.getByRole('combobox', { name: 'Categoría' });

    await fireEvent.change(category, { target: { value: 'cat-recetas' } });
    expect(titles()).toHaveLength(4);

    await fireEvent.change(category, { target: { value: 'cat-recetas/sub-pasta' } });
    expect(titles()).toEqual([CARBONARA]);

    await fireEvent.change(category, { target: { value: '' } });
    expect(titles()).toHaveLength(11);

    await fireEvent.change(category, { target: { value: 'cat-recetas' } });
    await press(/^No vistos/);
    expect(titles()).toEqual([TARTA, CALABAZA]);
    expect(screen.getByText('2 resultados de 11')).toBeTruthy();
  });

  it('should explain a search with no results and offer to clear it', async () => {
    await renderApp('#/todo');

    await fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar en todo' }), {
      target: { value: 'tarta de zanahoria' },
    });

    expect(await screen.findByText('Nada para «tarta de zanahoria»')).toBeTruthy();
    const clear = screen.getAllByRole('button', { name: 'Borrar búsqueda' });
    expect(clear).toHaveLength(2);
    await fireEvent.click(clear[1] as HTMLElement);
    await waitFor(() => expect(titles()).toHaveLength(11));
  });

  it('should explain filters with no results', async () => {
    await renderApp('#/todo');

    await press('Importantes');
    await fireEvent.change(screen.getByRole('combobox', { name: 'Tipo' }), {
      target: { value: 'video' },
    });

    expect(await screen.findByText('Ningún guardado cumple los dos a la vez.')).toBeTruthy();
    await press('Quitar filtros');
    expect(titles()).toHaveLength(11);
  });

  it('should say everything is seen when nothing is left unseen', async () => {
    const { service } = await renderApp('#/todo');
    for (const item of await service.listItems()) {
      if (!item.read) await service.setRead(item.id, true);
    }
    await waitFor(() => expect(screen.getByText('Todo visto')).toBeTruthy());

    await press(/^No vistos/);

    expect(await screen.findByText('No te queda nada sin ver.')).toBeTruthy();
    await press('Ver los 11 guardados');
    expect(titles()).toHaveLength(11);
  });

  it('should invite to save the first link when nothing is saved', async () => {
    const { service } = await renderApp('#/todo');
    for (const item of await service.listItems()) await service.deleteItem(item.id);

    expect(await screen.findByText('Aún no has guardado nada')).toBeTruthy();
  });

  it('should keep a card marked as seen while the unseen filter is on', async () => {
    await renderApp('#/todo');
    await press(/^No vistos/);
    const before = titles();

    await press(`Visto: ${before[0]}`);

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: `Visto: ${before[0]}`, pressed: true }),
      ).toBeTruthy(),
    );
    expect(titles()).toEqual(before);
  });
});

describe('Without a connection', () => {
  it('should not change the seen mark and say why', async () => {
    const { app } = await renderApp('#/todo', { online: false });
    const mark = screen.getByRole('button', { name: `Visto: ${TARTA}` });

    expect(mark.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Sin conexión')).toBeTruthy();
    await fireEvent.click(mark);
    expect(app.item('item-tarta')?.read).toBe(false);
  });
});

describe('Motion', () => {
  const animate = vi.fn();
  const reduced = (matches: boolean) =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: matches && query.includes('reduce'),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );

  beforeEach(() => {
    animate.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: animate,
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });

  it('should fade the whole list back in when a filter changes', async () => {
    reduced(false);
    await renderApp('#/categoria/cat-recetas');
    expect(animate).not.toHaveBeenCalled();

    await press('Importantes');

    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(animate.mock.calls[0]?.[0]).toEqual([{ opacity: 0.6 }, { opacity: 1 }]);
  });

  it('should not fade with reduced motion', async () => {
    reduced(true);
    await renderApp('#/categoria/cat-recetas');

    await press('Importantes');

    expect(titles()).toEqual([TARTA]);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('Filter helpers', () => {
  const item = (id: string, read: boolean): Item => ({ id, read }) as Item;

  it('should count the filters that are on', () => {
    expect(activeFilters(NO_FILTER)).toBe(0);
    expect(activeFilters({ unseen: true, starred: true, type: 'reel' })).toBe(3);
    expect(activeFilters({ ...NO_FILTER, categoryId: 'c' })).toBe(0);
    expect(activeFilters({ ...NO_FILTER, categoryId: 'c' }, { category: true })).toBe(1);
  });

  it('should tell filters apart by their choices', () => {
    expect(signature(NO_FILTER)).not.toBe(signature({ ...NO_FILTER, starred: true }));
    expect(signature(NO_FILTER)).toBe(signature({ ...NO_FILTER }));
  });

  it('should name how many filters leave nothing', () => {
    expect(filtersPhrase(1)).toBe('este filtro');
    expect(filtersPhrase(4)).toBe('los cuatro a la vez');
    expect(filtersPhrase(9)).toBe('los cuatro a la vez');
    expect(placedCount(1)).toBe('hay 1 por colocar');
  });

  it('should keep only the ones marked seen while showing, and only when unseen is on', () => {
    const base = [item('a', true), item('b', false), item('c', true)];
    expect(newlySeen(new Set(['a', 'b']), base)).toEqual(['a']);
    expect(applyUnseen(base, true, new Set(['a'])).map((i) => i.id)).toEqual(['a', 'b']);
    expect(applyUnseen(base, false, new Set()).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('should take the scope over the filter for the category', () => {
    expect(baseItems([], [], NO_FILTER, '', { categoryId: 'x' })).toEqual([]);
  });
});
