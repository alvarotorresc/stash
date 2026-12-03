import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { ChipRow, DestinationButton, FilterChip, SearchField, Spinner, Thumbnail } from './index';
import { text } from './test-utils';

describe('Components with only what they need', () => {
  it('should draw a Thumbnail with the first tone and the image icon', () => {
    const { container } = render(Thumbnail, {});

    expect(container.querySelector('svg')).toBeTruthy();
    expect((container.querySelector('.th') as HTMLElement).style.background).toContain('--t1');
  });

  it('should draw a Thumbnail from its image', () => {
    const { container } = render(Thumbnail, { src: 'blob:cover', size: 56 });

    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:cover');
  });

  it('should size a Spinner by default and by value', () => {
    const { container, rerender } = render(Spinner, {});
    const ring = () => container.querySelector('.ring') as HTMLElement;
    expect(ring().style.width).toBe('18px');

    void rerender({ size: 24 });
    expect(ring().style.width).toBe('24px');
  });

  it('should group chips as a scrolling row that is not sticky', () => {
    const { container } = render(ChipRow, { label: 'Filtros', children: text('uno') });

    const row = container.querySelector('.row') as HTMLElement;
    expect(row.classList.contains('scroll')).toBe(true);
    expect(row.classList.contains('sticky')).toBe(false);
  });

  it('should name a FilterChip with its count when it has one', () => {
    render(FilterChip, { label: 'No vistos', count: 3 });
    render(FilterChip, { label: 'Importantes', trailing: 'chevron_down' });

    expect(screen.getByRole('button', { name: 'No vistos, 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importantes' })).toBeTruthy();
  });

  it('should draw a DestinationButton with a hint, an icon and the other style', () => {
    render(DestinationButton, { label: 'Otra', hint: 'Recetas', other: true, icon: 'shelf' });

    const button = screen.getByRole('button', { name: /Otra/ });
    expect(button.querySelector('svg')).toBeTruthy();
    expect(button.textContent).toContain('Recetas');
  });

  it('should write into a SearchField', () => {
    render(SearchField, { label: 'Buscar' });

    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toBeTruthy();
  });
});
