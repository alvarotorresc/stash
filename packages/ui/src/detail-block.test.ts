import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { DetailBlock } from './index';

const content = createRawSnippet(() => ({ render: () => '<p>Cuatro ingredientes</p>' }));

describe('DetailBlock', () => {
  it('should show its content in a card', () => {
    const { container } = render(DetailBlock, { children: content });

    expect(screen.getByText('Cuatro ingredientes')).toBeTruthy();
    expect(container.querySelector('.card')).toBeTruthy();
    expect(container.querySelector('.caption')).toBeNull();
  });

  it('should show a caption above the content', () => {
    render(DetailBlock, { label: 'Nota propia', children: content });

    expect(screen.getByText('Nota propia')).toBeTruthy();
  });

  it('should be a button that goes somewhere when it is a row with onclick', async () => {
    const onclick = vi.fn();
    render(DetailBlock, { variant: 'row', label: 'Recetas › Postres', hint: 'Cambiar', onclick });

    await fireEvent.click(screen.getByRole('button', { name: /Recetas › Postres/ }));

    expect(onclick).toHaveBeenCalledOnce();
    expect(screen.getByText('Cambiar')).toBeTruthy();
  });

  it('should be a plain line with trailing content when it has no onclick', () => {
    render(DetailBlock, {
      variant: 'row',
      label: 'Visto',
      hint: 'Sin ver',
      children: createRawSnippet(() => ({ render: () => '<input type="checkbox" />' })),
    });

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Visto')).toBeTruthy();
    expect(screen.getByText('Sin ver')).toBeTruthy();
    expect(screen.getByRole('checkbox')).toBeTruthy();
  });

  it('should draw a bare row without hint or children', () => {
    render(DetailBlock, { variant: 'row', label: 'Abrir original' });

    expect(screen.getByText('Abrir original')).toBeTruthy();
  });
});
