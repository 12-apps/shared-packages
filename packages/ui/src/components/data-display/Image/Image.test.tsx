import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Image } from './Image';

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
});
