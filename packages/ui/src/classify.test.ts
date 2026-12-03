import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from './index';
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

  it('should draw its icon on the button too', () => {
    const { container } = render(Chip, { children: text('Casa'), icon: 'add', onclick: () => {} });

    expect(container.querySelector('button.chip svg')).toBeTruthy();
  });
});
