import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomBar, BottomSheet, Button, SHELF_TABS, UndoToast } from './index';
import { text } from './test-utils';

describe('BottomBar with the shelf tabs', () => {
  const tabs = [{ ...SHELF_TABS[0]!, count: 4 }, SHELF_TABS[1]!, SHELF_TABS[2]!];

  it('should list Bandeja, Categorías and Todo', () => {
    render(BottomBar, { active: 'inbox', onnavigate: vi.fn(), tabs });

    const names = screen.getAllByRole('button').map((button) => button.textContent?.trim());
    expect(names[0]).toContain('Bandeja');
    expect(names[1]).toBe('Categorías');
    expect(names[2]).toBe('Todo');
  });

  it('should mark the active tab as the current page', () => {
    render(BottomBar, { active: 'all', onnavigate: vi.fn(), tabs });

    expect(screen.getByRole('button', { name: 'Todo' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: /Bandeja/ }).getAttribute('aria-current')).toBeNull();
  });

  it('should show the inbox counter and say what it counts', () => {
    render(BottomBar, { active: 'categories', onnavigate: vi.fn(), tabs });

    expect(screen.getByRole('button', { name: 'Bandeja 4 por colocar' })).toBeTruthy();
  });

  it('should cap a large counter at 99+', () => {
    render(BottomBar, {
      active: 'inbox',
      onnavigate: vi.fn(),
      tabs: [{ ...SHELF_TABS[0]!, count: 140 }],
    });

    expect(screen.getByText('99+')).toBeTruthy();
  });

  it('should hide the counter when the inbox is empty', () => {
    const { container } = render(BottomBar, {
      active: 'inbox',
      onnavigate: vi.fn(),
      tabs: [{ ...SHELF_TABS[0]!, count: 0 }, SHELF_TABS[1]!],
    });

    expect(container.querySelector('.badge')).toBeNull();
  });

  it('should say nothing extra for a counter without a label', () => {
    render(BottomBar, {
      active: 'inbox',
      onnavigate: vi.fn(),
      tabs: [{ id: 'all', label: 'Todo', icon: 'all', count: 3 }],
    });

    expect(screen.getByRole('button', { name: 'Todo 3' })).toBeTruthy();
  });

  it('should navigate to the pressed tab', async () => {
    const onnavigate = vi.fn();
    render(BottomBar, { active: 'inbox', onnavigate, tabs });

    await fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));

    expect(onnavigate).toHaveBeenCalledWith('categories');
  });
});

describe('Button variants', () => {
  it('should draw the solid destructive button', () => {
    render(Button, { variant: 'danger-solid', children: text('Borrar categoría') });

    expect(screen.getByRole('button', { name: 'Borrar categoría' }).classList).toContain(
      'danger-solid',
    );
  });

  it('should not react when disabled', () => {
    render(Button, { variant: 'primary', disabled: true, children: text('Guardar') });

    expect(screen.getByRole('button', { name: 'Guardar' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('BottomSheet with a title', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should show the title and a close button that closes it', async () => {
    const onclose = vi.fn();
    render(BottomSheet, {
      open: true,
      onclose,
      label: 'Colocar',
      title: 'Colocar en',
      children: text('x'),
    });

    expect(screen.getByRole('heading', { name: 'Colocar en' })).toBeTruthy();
    await fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' }).at(-1)!);

    expect(onclose).toHaveBeenCalledOnce();
  });
});

describe('UndoToast timer bar', () => {
  it('should drain over the toast lifetime and pause with focus', async () => {
    const { container } = render(UndoToast, {
      toast: { id: 1, message: 'Colocada en Recetas' },
      onundo: vi.fn(),
      onexpire: vi.fn(),
      duration: 5000,
    });

    const bar = container.querySelector<HTMLElement>('.bar');
    expect(bar?.style.animationDuration).toBe('5000ms');
    expect(bar?.classList.contains('paused')).toBe(false);

    await fireEvent.focusIn(screen.getByRole('button', { name: 'Deshacer' }));
    expect(bar?.classList.contains('paused')).toBe(true);
  });
});
