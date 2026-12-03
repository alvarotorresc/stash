import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { Shelf, type ShelfSubcategory } from './index';

const subs: ShelfSubcategory[] = [
  { id: 'postres', name: 'Postres', count: 10, unseen: 4 },
  { id: 'cenas', name: 'Cenas', count: 1, unseen: 0 },
];

function setup(props: Record<string, unknown> = {}) {
  const handlers = { onopen: vi.fn(), onopensub: vi.fn(), onopenunseen: vi.fn() };
  const view = render(Shelf, {
    name: 'Recetas',
    count: 28,
    unseen: 11,
    covers: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg'],
    subcategories: subs,
    ...handlers,
    ...props,
  });
  return { ...handlers, ...view };
}

describe('Shelf', () => {
  it('should be a region named after the category', () => {
    setup();

    expect(screen.getByRole('region', { name: 'Recetas' })).toBeTruthy();
  });

  it('should show the count and how many are unseen', () => {
    setup();

    expect(screen.getByText('28 guardados')).toBeTruthy();
    expect(screen.getByText('11 sin ver')).toBeTruthy();
  });

  it('should say when everything has been seen', () => {
    setup({ unseen: 0 });

    expect(screen.getByText('Todo visto')).toBeTruthy();
    expect(screen.queryByText(/sin ver/)).toBeNull();
  });

  it('should use the singular for one saved item', () => {
    setup({ count: 1 });

    expect(screen.getByText('1 guardado')).toBeTruthy();
  });

  it('should draw at most four cover thumbnails', () => {
    const { container } = setup();

    expect(container.querySelectorAll('.cover img')).toHaveLength(4);
    expect(container.querySelector('.cover')?.classList.contains('c4')).toBe(true);
  });

  it('should adapt the mosaic to fewer thumbnails', () => {
    const { container } = setup({ covers: ['a.jpg', 'b.jpg', 'c.jpg'] });

    expect(container.querySelector('.cover')?.classList.contains('c3')).toBe(true);
  });

  it('should show an empty cover without thumbnails', () => {
    const { container } = setup({ covers: [] });

    expect(container.querySelector('.cover img')).toBeNull();
    expect(container.querySelector('.cover .empty')).toBeTruthy();
  });

  it('should open the category from the head', async () => {
    const { onopen } = setup();

    await fireEvent.click(screen.getByRole('button', { name: /Recetas/ }));

    expect(onopen).toHaveBeenCalledOnce();
  });

  it('should list subcategories with their counts', () => {
    setup();

    const list = screen.getByRole('list', { name: 'Subcategorías de Recetas' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Postres: 10 guardados' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cenas: 1 guardado' })).toBeTruthy();
  });

  it('should open a subcategory with everything in it', async () => {
    const { onopensub, onopenunseen } = setup();

    await fireEvent.click(screen.getByRole('button', { name: 'Postres: 10 guardados' }));

    expect(onopensub).toHaveBeenCalledWith('postres');
    expect(onopenunseen).not.toHaveBeenCalled();
  });

  it('should open a subcategory already filtered by unseen from the counter', async () => {
    const { onopensub, onopenunseen } = setup();

    await fireEvent.click(
      screen.getByRole('button', { name: 'Postres: 4 sin ver. Abrir solo los no vistos' }),
    );

    expect(onopenunseen).toHaveBeenCalledWith('postres');
    expect(onopensub).not.toHaveBeenCalled();
  });

  it('should hide the counter of a subcategory with nothing unseen', () => {
    setup();

    expect(screen.queryByRole('button', { name: /Cenas: \d+ sin ver/ })).toBeNull();
  });

  it('should not list subcategories when there are none', () => {
    setup({ subcategories: [] });

    expect(screen.queryByRole('list')).toBeNull();
  });

  it('should tolerate missing subcategory handlers', async () => {
    setup({ onopensub: undefined, onopenunseen: undefined });

    await fireEvent.click(screen.getByRole('button', { name: 'Postres: 10 guardados' }));
    await fireEvent.click(
      screen.getByRole('button', { name: 'Postres: 4 sin ver. Abrir solo los no vistos' }),
    );

    expect(screen.getByRole('region', { name: 'Recetas' })).toBeTruthy();
  });
});

describe('Shelf with only what it needs', () => {
  it('should show an empty cover and no subcategories by default', () => {
    const { container } = render(Shelf, { name: 'Casa', count: 0, unseen: 0, onopen: () => {} });

    expect(container.querySelector('.empty')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText('0 guardados')).toBeTruthy();
  });
});
