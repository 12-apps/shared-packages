import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { Text } from './Text';

/** `transition="none"` on the web `Text` (FUT-8509). */
it.each(['body', 'heading', 'caption', 'overline', 'figure', 'code'] as const)('lets a %s change at once', (variant) => {
  render(<Text dataTestId="text" variant={variant} transition="none">12:30</Text>);
  const text = screen.getByTestId('text');
  expect(window.getComputedStyle(text).transition).toBe('none');
  for (const name of ['transition', 'customtransition']) expect(text).not.toHaveAttribute(name);
});

it('keeps the 0.2s fade when it is not set', () => {
  render(<Text dataTestId="text">12:30</Text>);
  expect(window.getComputedStyle(screen.getByTestId('text')).transition).toBe('all 0.2s ease');
});
