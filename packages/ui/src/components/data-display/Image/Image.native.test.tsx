import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Image } from './Image.native';
import { NATIVE_RESIZE_MODE } from './Image.metrics';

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
});
