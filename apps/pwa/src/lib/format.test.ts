import { describe, expect, it } from 'vitest';
import { withoutTitle } from './format';

const item = (title: string, customTitle: string | null = null) => ({ title, customTitle });

describe('withoutTitle', () => {
  it('should drop the title from the start of the text', () => {
    const text = 'Flan de huevo sin horno\n\nIngredientes:\n- 4 huevos';
    expect(withoutTitle(text, item('Flan de huevo sin horno'))).toBe('Ingredientes:\n- 4 huevos');
  });

  it('should ignore extra spaces when comparing', () => {
    expect(withoutTitle('  Flan   de huevo\nCuatro huevos', item('Flan de  huevo'))).toBe(
      'Cuatro huevos',
    );
  });

  it('should drop a card description that is only the title', () => {
    expect(withoutTitle('Flan de huevo sin horno', item('Flan de huevo sin horno'))).toBe('');
  });

  it('should drop the line a clipped title came from, ellipsis included', () => {
    const text = 'Flan de huevo en cinco minutos, sin horno y sin lío\n\nCuatro huevos';
    expect(withoutTitle(text, item('Flan de huevo en cinco minutos…'))).toBe('Cuatro huevos');
  });

  it('should drop a clipped title and its unfinished word from a one-line description', () => {
    expect(withoutTitle('Flan de huevo sin hornos baratos', item('Flan de huevo sin hor…'))).toBe(
      'baratos',
    );
  });

  it('should keep the text when it starts with something else', () => {
    expect(withoutTitle('Cuatro huevos y leche', item('Flan de huevo'))).toBe(
      'Cuatro huevos y leche',
    );
  });

  it('should not cut a longer word that begins like the title', () => {
    expect(withoutTitle('Flanes y natillas', item('Flan'))).toBe('Flanes y natillas');
  });

  it('should keep the whole text when the user typed a title', () => {
    const text = 'Flan de huevo sin horno\n\nIngredientes';
    expect(withoutTitle(text, item('Flan de huevo sin horno', 'Postre del domingo'))).toBe(text);
  });

  it('should keep the text when the title is empty', () => {
    expect(withoutTitle('Hola', item('…'))).toBe('Hola');
  });
});
