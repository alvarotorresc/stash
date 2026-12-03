import { describe, expect, it } from 'vitest';
import { cleanDescription, cleanText, extractMeta, MAX_DESCRIPTION, toIsoDate } from './meta';

describe('cleanText', () => {
  it('should collapse whitespace and cap the length', () => {
    expect(cleanText(`  a\n  b  ${'c'.repeat(20)}`, 10)).toBe('a b ccccc…');
  });

  it.each([null, undefined, '', '   '])('should return null for %j', (value) => {
    expect(cleanText(value)).toBeNull();
  });
});

describe('toIsoDate', () => {
  it.each([
    ['2025-03-04', '2025-03-04'],
    ['2025-03-04T10:00:00+02:00', '2025-03-04T08:00:00.000Z'],
    ['not a date', null],
    [null, null],
  ])('should normalize %j to %j', (value, expected) => {
    expect(toIsoDate(value)).toBe(expected);
  });
});

describe('cleanText with spoofing characters', () => {
  it('should remove bidi overrides and control characters', () => {
    expect(cleanText('invoice‮fdp.exe\u0007')).toBe('invoicefdp.exe');
  });

  it('should not split a surrogate pair when capping', () => {
    const out = cleanText(`abc${'😀'.repeat(10)}`, 5) ?? '';
    expect(() => encodeURIComponent(out)).not.toThrow();
  });
});

describe('extractMeta image', () => {
  it.each([
    'http://169.254.169.254/latest/meta-data/',
    'http://127.0.0.1:8080/a.png',
    'http://localhost/a.png',
  ])('should drop the internal-network image %s', (image) => {
    const doc = new DOMParser().parseFromString(
      `<meta property="og:image" content="${image}">`,
      'text/html',
    );
    expect(extractMeta(doc, 'https://blog.example.com/a').imageUrl).toBeNull();
  });
});

describe('cleanDescription', () => {
  it('should keep the lines and paragraphs of a recipe caption', () => {
    const caption =
      'Tarta de queso\n\nIngredientes:\n- 4 huevos\n- 300 g de queso\n\n\n\nHorno 25 min.';
    expect(cleanDescription(caption)).toBe(
      'Tarta de queso\n\nIngredientes:\n- 4 huevos\n- 300 g de queso\n\nHorno 25 min.',
    );
  });

  it('should cap the text at the description limit, ellipsis included', () => {
    const out = cleanDescription(`${'a'.repeat(MAX_DESCRIPTION)}b`) ?? '';
    expect(out).toHaveLength(MAX_DESCRIPTION);
    expect(out.endsWith('…')).toBe(true);
  });

  it('should keep a caption of 1,500 characters whole', () => {
    expect(cleanDescription('word '.repeat(300).trim())).toHaveLength(1499);
  });

  it.each([null, undefined, '', ' \n \n '])('should return null for %j', (value) => {
    expect(cleanDescription(value)).toBeNull();
  });

  it('should keep markup as plain text instead of reading it', () => {
    expect(cleanDescription('<b>bold</b>\n<script>x()</script>')).toBe(
      '<b>bold</b>\n<script>x()</script>',
    );
  });
});

describe('extractMeta description', () => {
  it('should keep the line breaks of an Open Graph description', () => {
    const doc = new DOMParser().parseFromString(
      '<meta property="og:description" content="Receta&#10;&#10;- 2 huevos&#10;- leche">',
      'text/html',
    );
    expect(extractMeta(doc, 'https://blog.example.com/a').description).toBe(
      'Receta\n\n- 2 huevos\n- leche',
    );
  });
});
