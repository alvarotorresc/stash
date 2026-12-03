import { DURATION, prefersReducedMotion } from '@stash/ui';
import { quintOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';

/*
 * Motion of the inbox. Reduced motion uses the same shorter durations the CSS tokens give
 * (--dur-leave 80 ms, --dur-fast 120 ms) and never moves anything: only opacity changes.
 */
const leave = () => (prefersReducedMotion() ? 80 : DURATION.leave);
const enter = () => (prefersReducedMotion() ? 120 : DURATION.fast);

/** The placed card goes out with a fade. */
export function cardOut(_node?: Element): TransitionConfig {
  void _node;
  return { duration: leave(), easing: quintOut, css: (t) => `opacity: ${t}` };
}

/** The next card comes in after the previous one is gone, so they never overlap. */
export function cardIn(_node?: Element): TransitionConfig {
  void _node;
  return { duration: enter(), delay: leave(), easing: quintOut, css: (t) => `opacity: ${t}` };
}

/** The counter swaps its number with a 4 px shift; with reduced motion, only a fade. */
export function digit(_node: Element, { out = false }: { out?: boolean } = {}): TransitionConfig {
  const shift = prefersReducedMotion() ? 0 : out ? -4 : 4;
  return {
    duration: enter(),
    easing: quintOut,
    css: (t, u) => `opacity: ${t}; transform: translateY(${u * shift}px)`,
  };
}

/** Time the destinations ignore taps after a placement, so nothing is placed unseen. */
export const SETTLE_MS = () => leave() + enter();
