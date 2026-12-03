import { afterEach, describe, expect, it, vi } from 'vitest';
import { DURATION, EASE, prefersReducedMotion } from './motion';

describe('motion', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should keep the approved durations in milliseconds', () => {
    expect(DURATION.press).toBe(100);
    expect(DURATION.fast).toBe(140);
    expect(DURATION.base).toBe(200);
    expect(DURATION.slow).toBe(260);
    expect(DURATION.stagger).toBe(60);
  });

  it('should expose the four easing curves as CSS strings', () => {
    expect(EASE.out).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
    expect(EASE.sheet).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
  });

  it('should report reduced motion when the media query matches', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    expect(prefersReducedMotion()).toBe(true);
  });

  it('should report normal motion when the media query does not match', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    );
    expect(prefersReducedMotion()).toBe(false);
  });

  it('should report normal motion where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(false);
  });
});
