import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Image } from './Image';
import { fitWithin } from './Image.metrics';

describe('Image (web)', () => {
  it('is an <img> named by its alt, at the asked size, fitted and rounded', () => {
    render(<Image src="/a.png" alt="Banana prata" width={120} height={80} fit="contain" radius="md" dataTestId="product-photo" />);
    const img = screen.getByRole('img', { name: 'Banana prata' });
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('src', '/a.png');
    expect(img.style.width).toBe('7.5rem');
    expect(img.style.height).toBe('5rem');
    expect(img).toHaveAttribute('data-testid', 'product-photo');
    expect(img.style.objectFit).toBe('contain');
    expect(img.style.borderRadius).toBe('0.5rem');
  });

  it('defaults to cover, no radius, lazy loading and the image test id', () => {
    render(<Image src="/b.png" alt="Logo" />);
    const img = screen.getByTestId('image');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img.style.objectFit).toBe('cover');
    expect(img.style.height).toBe('auto');
    expect(['0', '0rem', '0px']).toContain(img.style.borderRadius);
  });

  it('hides a decorative picture (empty alt) from assistive technology', () => {
    render(<Image src="/c.png" alt="" />);
    const img = screen.getByTestId('image');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('reports load and error', () => {
    const onLoad = vi.fn();
    const onError = vi.fn();
    render(<Image src="/d.png" alt="Foto" onLoad={onLoad} onError={onError} />);
    const img = screen.getByRole('img', { name: 'Foto' });
    fireEvent.load(img);
    fireEvent.error(img);
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('keeps the aspect ratio when only one side is set', () => {
    render(<Image src="/e.png" alt="Capa" width={200} aspectRatio={2} radius="full" />);
    const img = screen.getByRole('img', { name: 'Capa' });
    expect(img.style.aspectRatio).toBe('2');
    expect(img.style.borderRadius).toBe('50%');
    expect(img.style.width).toBe('12.5rem');
  });

  it('draws a picture no larger than its limits, at its own size below them', () => {
    render(<Image src="/f.png" alt="Foto" maxWidth={160} maxHeight={160} fit="contain" />);
    const img = screen.getByRole('img', { name: 'Foto' });
    // The browser scales the picture down to both limits and never up: no box is set.
    expect(img.style.maxWidth).toBe('10rem');
    expect(img.style.maxHeight).toBe('10rem');
    expect(img.style.width).toBe('');
    expect(img.style.height).toBe('auto');
  });

  it('is never wider than its parent when no limit is given', () => {
    render(<Image src="/g.png" alt="Foto" />);
    const img = screen.getByRole('img', { name: 'Foto' });
    expect(img.style.maxWidth).toBe('100%');
    expect(img.style.maxHeight).toBe('');
  });

  it('fetches an eager picture at once, as a plain <img> does', () => {
    render(<Image src="blob:picked" alt="Foto" loading="eager" />);
    const img = screen.getByRole('img', { name: 'Foto' });
    expect(img).not.toHaveAttribute('loading');
    expect(img).not.toHaveAttribute('decoding');
  });

  it('decodes a lazy picture off the main thread', () => {
    render(<Image src="/h.png" alt="Foto" />);
    expect(screen.getByRole('img', { name: 'Foto' })).toHaveAttribute('decoding', 'async');
  });

  it('takes a line of its own, or sits on the text line when inline', () => {
    render(
      <>
        <Image src="/i.png" alt="Bloco" />
        <Image src="/j.png" alt="Na linha" inline />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Bloco' }).style.display).toBe('block');
    expect(screen.getByRole('img', { name: 'Na linha' }).style.display).toBe('');
  });
});

describe('fitWithin', () => {
  it('scales a picture down to both limits, keeping its shape', () => {
    expect(fitWithin({ width: 400, height: 200 }, 160, 160)).toEqual({ width: 160, height: 80 });
    expect(fitWithin({ width: 200, height: 400 }, 160, 160)).toEqual({ width: 80, height: 160 });
  });

  it('never enlarges a picture smaller than its limits', () => {
    expect(fitWithin({ width: 40, height: 40 }, 160, 160)).toEqual({ width: 40, height: 40 });
  });

  it('applies the one limit given', () => {
    expect(fitWithin({ width: 400, height: 200 }, 100, undefined)).toEqual({ width: 100, height: 50 });
    expect(fitWithin({ width: 400, height: 200 }, undefined, 50)).toEqual({ width: 100, height: 50 });
    expect(fitWithin({ width: 400, height: 200 }, undefined, undefined)).toEqual({ width: 400, height: 200 });
  });
});
