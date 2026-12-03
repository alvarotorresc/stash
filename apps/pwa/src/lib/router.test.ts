import { describe, expect, it } from 'vitest';
import { parseHash, pathOf, type Route } from './router.svelte';

describe('routes', () => {
  it.each<[string, Route]>([
    ['#/', { name: 'inbox' }],
    ['', { name: 'inbox' }],
    ['#/categorias', { name: 'categories' }],
    ['#/todo', { name: 'all' }],
    ['#/categorias/gestionar', { name: 'manage' }],
    ['#/ajustes', { name: 'settings' }],
    ['#/ficha/abc', { name: 'item', id: 'abc' }],
    ['#/categoria/recetas', { name: 'category', id: 'recetas' }],
    ['#/categoria/recetas/postres', { name: 'category', id: 'recetas', subId: 'postres' }],
    [
      '#/categoria/recetas/postres?sin-ver',
      { name: 'category', id: 'recetas', subId: 'postres', unseen: true },
    ],
    ['#/categoria/recetas?sin-ver', { name: 'category', id: 'recetas', unseen: true }],
  ])('should read %s and write it back', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
    if (hash !== '' && hash !== '#/' && hash.length > 1) expect(`#${pathOf(route)}`).toBe(hash);
  });

  it('should send what it does not know to the inbox', () => {
    expect(parseHash('#/buscar')).toEqual({ name: 'inbox' });
    expect(parseHash('#/leer/abc')).toEqual({ name: 'inbox' });
    expect(parseHash('#/categoria/a/b/c')).toEqual({ name: 'inbox' });
  });

  it('should survive a broken escape in an id', () => {
    expect(parseHash('#/ficha/%E0%A4%A')).toEqual({ name: 'inbox' });
    expect(parseHash('#/categoria/%E0%A4%A')).toEqual({ name: 'inbox' });
  });

  it('should keep an id with a slash or spaces in one piece', () => {
    const route: Route = { name: 'category', id: 'a/b c', subId: 'd?e' };
    expect(parseHash(`#${pathOf(route)}`)).toEqual(route);
  });
});
