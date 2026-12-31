import { render, screen } from '@testing-library/react';
import { Image as RNImage } from 'react-native';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Image } from './Image.native';
import { NATIVE_RESIZE_MODE } from './Image.metrics';

/** The device answers a picture's own size as `natural`, or fails to read it. */
function pictureIs(natural: { width: number; height: number } | null) {
  return vi.spyOn(RNImage, 'getSize').mockImplementation(((_uri: string, success: (w: number, h: number) => void, failure?: (e: unknown) => void) => {
    if (natural) success(natural.width, natural.height);
    else failure?.(new Error('unreadable'));
  }) as typeof RNImage.getSize);
}

afterEach(() => {
  vi.restoreAllMocks();
});

/** Rendered through react-native-web: `testID` is `data-testid`, `role` is the DOM role. */
describe('Image (native)', () => {
  it('is an image named by its alt, at the asked size, rounded', () => {
    render(<Image src="https://x.y/a.png" alt="Banana prata" width={120} height={80} radius="lg" dataTestId="product-photo" />);
    const box = screen.getByTestId('product-photo');
    expect(box).toHaveAttribute('role', 'img');
    expect(box).toHaveAttribute('aria-label', 'Banana prata');
    expect(box).toHaveStyle({ width: '120px', height: '80px' });
    expect(box.innerHTML).toContain('https://x.y/a.png');
  });

  it('fills its parent width when neither width nor aspect ratio is set', () => {
    render(<Image src="https://x.y/b.png" alt="Logo" />);
    expect(screen.getByTestId('image')).toHaveStyle({ width: '100%' });
  });

  it('hides a decorative picture (empty alt)', () => {
    render(<Image src="https://x.y/c.png" alt="" />);
    const box = screen.getByTestId('image');
    expect(box).not.toHaveAttribute('role', 'img');
    expect(box).not.toHaveAttribute('aria-label');
  });

  it('maps each CSS fit to a react-native resize mode', () => {
    expect(NATIVE_RESIZE_MODE).toEqual({ cover: 'cover', contain: 'contain', fill: 'stretch', none: 'center' });
  });

  it.each([
    { natural: { width: 400, height: 200 }, drawn: { width: '160px', height: '80px' } },
    { natural: { width: 200, height: 400 }, drawn: { width: '80px', height: '160px' } },
    { natural: { width: 40, height: 40 }, drawn: { width: '40px', height: '40px' } },
  ])('draws a $natural.width by $natural.height picture inside its limits, never enlarged', async ({ natural, drawn }) => {
    const asked = pictureIs(natural);
    render(<Image src="https://x.y/d.png" alt="Foto" maxWidth={160} maxHeight={160} fit="contain" />);
    expect(await screen.findByTestId('image')).toHaveStyle(drawn);
    expect(asked).toHaveBeenCalledWith('https://x.y/d.png', expect.any(Function), expect.any(Function));
  });

  it('holds the box of its limits while the size is unknown or unreadable', () => {
    pictureIs(null);
    render(<Image src="https://x.y/e.png" alt="Foto" maxWidth={160} maxHeight={120} />);
    expect(screen.getByTestId('image')).toHaveStyle({ width: '160px', height: '120px' });
  });

  it('measures the new picture when the address changes', async () => {
    pictureIs({ width: 400, height: 200 });
    const { rerender } = render(<Image src="https://x.y/f.png" alt="Foto" maxWidth={160} maxHeight={160} />);
    expect(await screen.findByTestId('image')).toHaveStyle({ width: '160px', height: '80px' });
    pictureIs({ width: 40, height: 40 });
    rerender(<Image src="https://x.y/g.png" alt="Foto" maxWidth={160} maxHeight={160} />);
    await vi.waitFor(() => expect(screen.getByTestId('image')).toHaveStyle({ width: '40px', height: '40px' }));
  });

  it('asks no size for a picture with a box of its own', () => {
    const asked = pictureIs({ width: 400, height: 200 });
    render(<Image src="https://x.y/h.png" alt="Foto" width={120} height={80} maxWidth={160} />);
    expect(screen.getByTestId('image')).toHaveStyle({ width: '120px', height: '80px' });
    expect(asked).not.toHaveBeenCalled();
  });

  it('takes the web-only loading and inline props without drawing them', () => {
    render(<Image src="https://x.y/i.png" alt="Foto" width={10} height={10} loading="eager" inline />);
    const box = screen.getByTestId('image');
    expect(box).not.toHaveAttribute('loading');
    expect(box).not.toHaveAttribute('inline');
  });
});
