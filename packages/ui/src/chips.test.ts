import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { ChipRow, DestinationButton, FilterChip } from './index';

describe('FilterChip', () => {
  it('should be a toggle button that is off by default', () => {
    render(FilterChip, { label: 'No vistos' });

    const chip = screen.getByRole('button', { name: 'No vistos' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(chip.getAttribute('type')).toBe('button');
  });

  it('should report it is on', () => {
    render(FilterChip, { label: 'No vistos', pressed: true });

    expect(screen.getByRole('button', { name: 'No vistos' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('should include the count in the accessible name', () => {
    render(FilterChip, { label: 'No vistos', count: 11 });

    expect(screen.getByRole('button', { name: 'No vistos, 11' })).toBeTruthy();
  });

  it('should show a count of zero', () => {
    render(FilterChip, { label: 'Postres', count: 0 });

    expect(screen.getByRole('button', { name: 'Postres, 0' })).toBeTruthy();
  });

  it('should call onclick', async () => {
    const onclick = vi.fn();
    render(FilterChip, { label: 'Importantes', onclick });

    await fireEvent.click(screen.getByRole('button'));

    expect(onclick).toHaveBeenCalledOnce();
  });

  it('should be disabled for assistive technology and the keyboard', () => {
    render(FilterChip, { label: 'Sin conexión', disabled: true });

    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
  });

  it('should draw the leading star filled and a trailing chevron', () => {
    const { container } = render(FilterChip, {
      label: 'Importantes',
      leading: 'star',
      trailing: 'chevron_down',
    });

    expect(container.querySelector('.lead.star svg.filled')).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });

  it('should draw a leading icon that is not the star unfilled', () => {
    const { container } = render(FilterChip, { label: 'Nueva', leading: 'plus', dashed: true });

    expect(container.querySelector('.lead.star')).toBeNull();
    expect(container.querySelector('svg.filled')).toBeNull();
    expect(container.querySelector('button')?.classList.contains('dashed')).toBe(true);
  });

  it('should pass menu attributes through', () => {
    render(FilterChip, { label: 'Tipo', 'aria-haspopup': 'menu', 'aria-expanded': false });

    const chip = screen.getByRole('button', { name: 'Tipo' });
    expect(chip.getAttribute('aria-haspopup')).toBe('menu');
    expect(chip.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('ChipRow', () => {
  const chips = createRawSnippet(() => ({ render: () => '<button type="button">Uno</button>' }));

  it('should group its chips under a name', () => {
    render(ChipRow, { label: 'Filtros', children: chips });

    const group = screen.getByRole('group', { name: 'Filtros' });
    expect(group.querySelector('button')).toBeTruthy();
    expect(group.classList.contains('scroll')).toBe(true);
    expect(group.classList.contains('sticky')).toBe(false);
  });

  it('should stick to the top when sticky', () => {
    render(ChipRow, { label: 'Filtros', sticky: true, children: chips });

    expect(screen.getByRole('group').classList.contains('sticky')).toBe(true);
  });

  it('should wrap when asked to', () => {
    render(ChipRow, { label: 'Subcategorías', layout: 'wrap', children: chips });

    expect(screen.getByRole('group').classList.contains('wrap')).toBe(true);
  });
});

describe('DestinationButton', () => {
  it('should show the label and the hint', () => {
    render(DestinationButton, { label: 'Postres', hint: 'Recetas' });

    const button = screen.getByRole('button', { name: 'Postres Recetas' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.classList.contains('other')).toBe(false);
  });

  it('should call onclick', async () => {
    const onclick = vi.fn();
    render(DestinationButton, { label: 'Postres', onclick });

    await fireEvent.click(screen.getByRole('button', { name: 'Postres' }));

    expect(onclick).toHaveBeenCalledOnce();
  });

  it('should draw the dashed "other" variant with an icon', () => {
    const { container } = render(DestinationButton, { label: 'Otra…', other: true, icon: 'shelf' });

    expect(screen.getByRole('button', { name: 'Otra…' }).classList.contains('other')).toBe(true);
    expect(container.querySelector('svg')).toBeTruthy();
  });
});
