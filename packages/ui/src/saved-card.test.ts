import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { SavedCard } from './index';

const base = {
  kind: 'reel' as const,
  title: 'Flan de huevo en cinco minutos',
  description: 'Cuatro huevos, leche y caramelo.',
  source: 'Instagram, @lacocinadeinma',
  date: 'hace 2 h',
  image: 'blob:flan',
};

function setup(props: Record<string, unknown> = {}) {
  const handlers = {
    onopen: vi.fn(),
    onopenoriginal: vi.fn(),
    ontoggleseen: vi.fn(),
    onretry: vi.fn(),
  };
  const view = render(SavedCard, { ...base, ...handlers, ...props });
  return { ...handlers, ...view };
}

describe('SavedCard (list)', () => {
  it('should show type, title, description, source and date', () => {
    setup();

    expect(screen.getByText('Reel')).toBeTruthy();
    expect(screen.getByRole('button', { name: base.title })).toBeTruthy();
    expect(screen.getByText(base.description)).toBeTruthy();
    expect(screen.getByText(base.source)).toBeTruthy();
    expect(screen.getByText('hace 2 h')).toBeTruthy();
  });

  it('should show the blue dot and a pressed-off mark while unseen', () => {
    const { container } = setup();

    expect(container.querySelector('li')?.classList.contains('unseen')).toBe(true);
    const mark = screen.getByRole('button', { name: `Visto: ${base.title}` });
    expect(mark.getAttribute('aria-pressed')).toBe('false');
  });

  it('should fade into the background once seen', () => {
    const { container } = setup({ seen: true });

    const card = container.querySelector('li');
    expect(card?.classList.contains('seen')).toBe(true);
    expect(card?.classList.contains('unseen')).toBe(false);
    expect(
      screen.getByRole('button', { name: `Visto: ${base.title}` }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('should ask to flip the seen state when the mark is pressed', async () => {
    const { ontoggleseen } = setup();

    await fireEvent.click(screen.getByRole('button', { name: `Visto: ${base.title}` }));

    expect(ontoggleseen).toHaveBeenCalledWith(true);
  });

  it('should ask to mark as unseen when a seen item is pressed', async () => {
    const { ontoggleseen } = setup({ seen: true });

    await fireEvent.click(screen.getByRole('button', { name: `Visto: ${base.title}` }));

    expect(ontoggleseen).toHaveBeenCalledWith(false);
  });

  it('should open the detail from the title', async () => {
    const { onopen, onopenoriginal } = setup();

    await fireEvent.click(screen.getByRole('button', { name: base.title }));

    expect(onopen).toHaveBeenCalledOnce();
    expect(onopenoriginal).not.toHaveBeenCalled();
  });

  it('should open the original from the thumbnail', async () => {
    const { onopen, onopenoriginal } = setup();

    await fireEvent.click(screen.getByRole('button', { name: `Abrir el original: ${base.title}` }));

    expect(onopenoriginal).toHaveBeenCalledOnce();
    expect(onopen).not.toHaveBeenCalled();
  });

  it('should make the thumbnail inert when there is nothing to open', () => {
    setup({ onopenoriginal: undefined });

    expect(screen.queryByRole('button', { name: /Abrir el original/ })).toBeNull();
  });

  it('should announce the star as Importante', () => {
    setup({ important: true });

    expect(screen.getByText('Importante')).toBeTruthy();
  });

  it('should not announce a star when it is not important', () => {
    setup();

    expect(screen.queryByText('Importante')).toBeNull();
  });

  it('should draw the image when there is one', () => {
    const { container } = setup();

    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:flan');
  });

  it('should draw a tile with the initial when a ready item has no image', () => {
    const { container } = setup({ image: undefined, initial: 'S', kind: 'article' });

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.thumb.tile')?.textContent).toContain('S');
    expect(screen.getByText('Artículo')).toBeTruthy();
  });

  it('should draw a dashed placeholder when there is neither image nor initial', () => {
    const { container } = setup({ image: undefined, initial: undefined });

    expect(container.querySelector('.thumb.bare')).toBeTruthy();
  });

  it('should offer to retry an unreadable link', async () => {
    const { onretry, container } = setup({
      kind: 'link',
      status: 'unreadable',
      image: undefined,
      initial: 'i',
      title: 'instagram.com/reel/C8w1',
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Reintentar lectura' }));

    expect(onretry).toHaveBeenCalledOnce();
    expect(screen.getByText('Enlace')).toBeTruthy();
    expect(container.querySelector('.thumb.bare')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Abrir el original/ })).toBeNull();
  });

  it('should not offer retry without a handler or for a readable link', () => {
    setup({ status: 'unreadable', onretry: undefined });
    setup();

    expect(screen.queryByRole('button', { name: 'Reintentar lectura' })).toBeNull();
  });

  it('should show a queued item with the offline type and no actions on the original', () => {
    setup({ status: 'queued', kind: 'link', image: undefined, source: 'Pendiente de subir' });

    expect(screen.getByText('En cola')).toBeTruthy();
    expect(screen.queryByText('Enlace')).toBeNull();
    expect(screen.queryByRole('button', { name: /Abrir el original/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar lectura' })).toBeNull();
  });

  it('should render extra content under the text', () => {
    setup({
      footer: createRawSnippet(() => ({ render: () => '<button type="button">Colocar</button>' })),
    });

    expect(screen.getByRole('button', { name: 'Colocar' })).toBeTruthy();
  });

  it('should leave out the description and date when not given', () => {
    setup({ description: undefined, date: undefined });

    expect(screen.queryByText(base.description)).toBeNull();
    expect(screen.queryByText('hace 2 h')).toBeNull();
  });
});

describe('SavedCard (grid)', () => {
  it('should show the photo, the type badge, title and source', () => {
    const { container } = setup({ variant: 'grid' });

    expect(container.querySelector('li.grid img')?.getAttribute('src')).toBe('blob:flan');
    expect(screen.getByText('Reel')).toBeTruthy();
    expect(screen.getByRole('button', { name: base.title })).toBeTruthy();
    expect(screen.getByText(base.source)).toBeTruthy();
    expect(screen.queryByText(base.description)).toBeNull();
  });

  it('should open the original from the photo and the detail from the title', async () => {
    const { onopen, onopenoriginal } = setup({ variant: 'grid' });

    await fireEvent.click(screen.getByRole('button', { name: `Abrir el original: ${base.title}` }));
    await fireEvent.click(screen.getByRole('button', { name: base.title }));

    expect(onopenoriginal).toHaveBeenCalledOnce();
    expect(onopen).toHaveBeenCalledOnce();
  });

  it('should toggle the seen mark', async () => {
    const { ontoggleseen } = setup({ variant: 'grid', seen: true });

    await fireEvent.click(screen.getByRole('button', { name: `Visto: ${base.title}` }));

    expect(ontoggleseen).toHaveBeenCalledWith(false);
  });

  it('should show the star over the photo', () => {
    setup({ variant: 'grid', important: true });

    expect(screen.getByText('Importante')).toBeTruthy();
  });

  it('should draw the tile for an article without image', () => {
    const { container } = setup({
      variant: 'grid',
      kind: 'article',
      image: undefined,
      initial: 'C',
    });

    expect(container.querySelector('.photo.tile .letter')?.textContent).toBe('C');
  });

  it('should show an unreadable link with a retry button and no original', async () => {
    const { onretry } = setup({
      variant: 'grid',
      kind: 'link',
      status: 'unreadable',
      image: undefined,
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Reintentar lectura' }));

    expect(onretry).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /Abrir el original/ })).toBeNull();
  });

  it('should show a queued item and render the footer', () => {
    setup({
      variant: 'grid',
      status: 'queued',
      kind: 'link',
      image: undefined,
      footer: createRawSnippet(() => ({ render: () => '<p>Pie</p>' })),
    });

    expect(screen.getByText('En cola')).toBeTruthy();
    expect(screen.getByText('Pie')).toBeTruthy();
  });

  it('should fade once seen', () => {
    const { container } = setup({ variant: 'grid', seen: true });

    expect(container.querySelector('li')?.classList.contains('seen')).toBe(true);
  });
});
