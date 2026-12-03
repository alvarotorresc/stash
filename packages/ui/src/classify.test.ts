import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { CategoryPicker, Chip } from './index';
import { text } from './test-utils';

describe('Chip', () => {
  it('should be a toggle button when pressable', async () => {
    const onclick = vi.fn();
    render(Chip, { children: text('Casa'), selected: true, onclick });
    const chip = screen.getByRole('button', { name: 'Casa' });

    await fireEvent.click(chip);

    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(onclick).toHaveBeenCalledOnce();
  });

  it('should be plain text without onclick', () => {
    const { container } = render(Chip, { children: text('Alta'), icon: 'add' });

    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('span.chip svg')).toBeTruthy();
  });
});

describe('CategoryPicker', () => {
  const categories = [
    { id: 'c1', name: 'Recetas' },
    { id: 'c2', name: 'Casa' },
  ];

  it('should select and clear a category', async () => {
    const onselect = vi.fn();
    render(CategoryPicker, { categories, selected: 'c1', onselect, oncreate: () => {} });

    expect(screen.getByRole('group', { name: 'Categoría' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Casa' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Recetas' }));

    expect(onselect).toHaveBeenNthCalledWith(1, 'c2');
    expect(onselect).toHaveBeenNthCalledWith(2, null);
  });

  it('should create a category inline with Enter', async () => {
    const oncreate = vi.fn();
    render(CategoryPicker, { categories, selected: null, onselect: () => {}, oncreate });

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva' }));
    const input = screen.getByRole('textbox', { name: 'Nombre de la categoría nueva' });
    expect(document.activeElement).toBe(input);
    await fireEvent.input(input, { target: { value: '  Viajes ' } });
    await fireEvent.keyDown(input, { key: 'Enter' });

    expect(oncreate).toHaveBeenCalledWith('Viajes');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Nueva' })).toBeTruthy();
  });

  it('should create with the Añadir button and ignore an empty name', async () => {
    const oncreate = vi.fn();
    render(CategoryPicker, { categories, selected: null, onselect: () => {}, oncreate });

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(oncreate).not.toHaveBeenCalled();
  });

  it('should cancel with Escape and ignore other keys', async () => {
    const oncreate = vi.fn();
    render(CategoryPicker, { categories, selected: null, onselect: () => {}, oncreate });

    await fireEvent.click(screen.getByRole('button', { name: 'Nueva' }));
    const input = screen.getByRole('textbox');
    await fireEvent.keyDown(input, { key: 'a' });
    await fireEvent.keyDown(input, { key: 'Escape' });

    expect(oncreate).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
