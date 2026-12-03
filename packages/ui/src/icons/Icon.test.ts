import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { Icon, icons, type IconName } from '../index';

describe('Icon', () => {
  it('should be hidden from assistive technology when it has no label', () => {
    const { container } = render(Icon, { name: 'search' });

    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('role')).toBeNull();
  });

  it('should expose an image role when labelled', () => {
    render(Icon, { name: 'search', label: 'Buscar' });

    expect(screen.getByRole('img', { name: 'Buscar' })).toBeTruthy();
  });

  it('should draw every shape of the icon on a 24 px grid', () => {
    const { container } = render(Icon, { name: 'check_circle', size: 18 });

    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg?.getAttribute('width')).toBe('18');
    expect(svg?.querySelectorAll('circle, path')).toHaveLength(icons.check_circle.length);
  });

  it('should draw rectangles, circles and paths', () => {
    const { container } = render(Icon, { name: 'reel' });

    expect(container.querySelector('rect')).toBeTruthy();
    expect(container.querySelector('path')).toBeTruthy();
    expect(render(Icon, { name: 'circle' }).container.querySelector('circle')).toBeTruthy();
  });

  it('should fill the shapes only when filled', () => {
    const plain = render(Icon, { name: 'star' }).container.querySelector('svg');
    const filled = render(Icon, { name: 'star', filled: true }).container.querySelector('svg');

    expect(plain?.classList.contains('filled')).toBe(false);
    expect(filled?.classList.contains('filled')).toBe(true);
  });

  it('should draw every icon in the set', () => {
    for (const name of Object.keys(icons) as IconName[]) {
      const { container, unmount } = render(Icon, { name });
      expect(container.querySelectorAll('path, circle, rect').length).toBeGreaterThan(0);
      unmount();
    }
  });

  it('should keep the old names pointing at the new drawings', () => {
    expect(icons.add).toBe(icons.plus);
    expect(icons.delete).toBe(icons.trash);
  });
});
