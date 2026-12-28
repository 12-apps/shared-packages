import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

describe('Box (native): transition', () => {
  it.each(['colors', 'spacing'] as const)('the prop reaches no native style and does not warn: %s', (transition) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <>
        <Box transition={transition} bg="paper" bordered pl={3.25} testID="moving" />
        <Box bg="paper" bordered pl={3.25} testID="still" />
      </>,
    );
    const moving = screen.getByTestId('moving');
    const still = screen.getByTestId('still');
    // The end state, drawn at once: the same classes and inline style as the box without the prop.
    expect(moving.className).toBe(still.className);
    expect(moving.getAttribute('style')).toBe(still.getAttribute('style'));
    expect(getComputedStyle(moving).transition).toBe(getComputedStyle(still).transition);
    expect(moving.getAttributeNames()).not.toContain('transition');
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
    error.mockRestore();
  });
});
