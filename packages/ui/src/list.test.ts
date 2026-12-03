import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { AppHeader, IconButton, ScreenTitle, Thumbnail, rowExit } from './index';

describe('Thumbnail', () => {
  it('should paint the placeholder tone when there is no image', () => {
    const { container } = render(Thumbnail, { tone: 3, size: 56 });
    const box = container.querySelector<HTMLElement>('.th');

    expect(box?.style.background).toBe('var(--t3)');
    expect(box?.style.getPropertyValue('--size')).toBe('56px');
  });
});

describe('AppHeader and ScreenTitle', () => {
  it('should open settings from the gear', async () => {
    const onsettings = vi.fn();
    render(AppHeader, { onsettings });

    await fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));

    expect(onsettings).toHaveBeenCalledOnce();
  });

  it('should render the screen title and its subtitle', () => {
    render(ScreenTitle, { title: 'Pendientes', subtitle: '6 por leer' });

    expect(screen.getByRole('heading', { level: 1, name: 'Pendientes' })).toBeTruthy();
    expect(screen.getByText('6 por leer')).toBeTruthy();
  });

  it('should render the title alone', () => {
    const { container } = render(ScreenTitle, { title: 'Categorías' });

    expect(container.querySelector('p')).toBeNull();
  });

  it('should render an icon button with its accessible name', () => {
    render(IconButton, { icon: 'close', label: 'Cerrar' });

    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy();
  });
});

describe('rowExit', () => {
  const node = { offsetHeight: 72 } as HTMLElement;

  it('should fade first and then close the gap', () => {
    const config = rowExit(node, { reduced: false });

    expect(config.duration).toBe(360);
    expect(config.css?.(0.8, 0.2)).toMatch(/^opacity: 0\.5/);
    expect(config.css?.(0, 1)).toContain('height: 0px');
  });

  it('should only fade with reduced motion', () => {
    const config = rowExit(node, { reduced: true });

    expect(config.duration).toBe(150);
    expect(config.css?.(0.4, 0.6)).toBe('opacity: 0.4');
  });

  it('should follow the system preference by default', () => {
    expect(rowExit(node).duration).toBeGreaterThan(0);
  });
});
