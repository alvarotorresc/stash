/*
 * Motion constants mirrored from the tokens in styles/tokens.css.
 * Keep both in sync: CSS uses the custom properties, Svelte transitions use
 * these values. Durations are in milliseconds; easings are CSS strings.
 */

export const DURATION = {
  press: 100,
  leave: 100,
  fast: 140,
  base: 200,
  gap: 220,
  slow: 260,
  vt: 240,
  vtOut: 180,
  hold: 240,
  highlight: 900,
  pulse: 1200,
  moment: 640,
  undo: 5000,
  stagger: 60,
} as const;

export const EASE = {
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  inOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
  sheet: 'cubic-bezier(0.32, 0.72, 0, 1)',
  pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
