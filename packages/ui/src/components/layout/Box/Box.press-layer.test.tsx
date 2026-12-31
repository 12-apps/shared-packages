import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';

/** FUT-9595: `pressLayer` is for a device; the web draws the same empty box with it and without. */
describe('Box pressLayer (web)', () => {
  it('writes nothing to the page: the same element and the same styles', () => {
    render(
      <>
        <Box position="absolute" top="px(-8)" bottom="px(-8)" left={0} right={0} dataTestId="plain" />
        <Box pressLayer position="absolute" top="px(-8)" bottom="px(-8)" left={0} right={0} dataTestId="layer" />
      </>,
    );
    const plain = screen.getByTestId('plain');
    const layer = screen.getByTestId('layer');
    expect(layer.outerHTML).toBe(plain.outerHTML.replace('data-testid="plain"', 'data-testid="layer"'));
    expect(layer.className).toBe(plain.className);
    expect(getComputedStyle(layer).cssText).toBe(getComputedStyle(plain).cssText);
    expect(layer).not.toHaveAttribute('pressLayer');
    expect(layer).not.toHaveAttribute('presslayer');
  });
});
