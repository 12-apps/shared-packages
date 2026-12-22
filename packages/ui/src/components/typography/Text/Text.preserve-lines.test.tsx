import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { Text } from './Text';
import type { TextProps } from './Text.types';

/** `preserveLines` on the web `Text` (FUT-8178). */
it.each<[Partial<TextProps>, string]>([
  [{ preserveLines: true }, 'pre-wrap'],
  [{ preserveLines: true, noWrap: true }, 'nowrap'],
  [{ preserveLines: true, truncate: true }, 'nowrap'],
  [{ preserveLines: false }, ''],
  [{}, ''],
])('draws %j as white-space "%s"', (props, whiteSpace) => {
  render(<Text dataTestId="text" {...props}>{'{\n  "id": 1\n}'}</Text>);
  const text = screen.getByTestId('text');
  expect(window.getComputedStyle(text).whiteSpace).toBe(whiteSpace);
  expect(text.textContent).toBe('{\n  "id": 1\n}');
  expect(text).not.toHaveAttribute('preservelines');
});

it('works together with wrapAnywhere', () => {
  render(<Text dataTestId="text" preserveLines wrapAnywhere>x</Text>);
  expect(screen.getByTestId('text')).toHaveStyle({ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });
});
