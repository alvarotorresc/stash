import { SvelteSet } from 'svelte/reactivity';
import type { Item } from '../../lib/service';
import { newlySeen } from './filters';

/**
 * Remembers the items marked seen while only the unseen are shown, so they stay in the list until
 * the choices change. Call `update` from an effect with the current choices and the items that
 * pass every other filter.
 */
export class KeepSeen {
  readonly kept = new SvelteSet<string>();
  #key = '';
  // Not reactive on purpose: `update` runs in an effect, and reading what it writes would loop.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  #unseen = new Set<string>();

  update(key: string, unseen: boolean, base: readonly Item[]) {
    if (key !== this.#key || !unseen) {
      this.kept.clear();
      this.#key = key;
    } else {
      for (const id of newlySeen(this.#unseen, base)) this.kept.add(id);
    }
    this.#unseen.clear();
    if (unseen) for (const item of base) if (!item.read) this.#unseen.add(item.id);
  }
}
