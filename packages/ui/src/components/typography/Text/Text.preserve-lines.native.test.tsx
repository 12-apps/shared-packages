import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { Text } from './Text.native';

/** `preserveLines` on the native `Text` (FUT-8178): React Native always keeps the lines. */
it('is accepted, changes nothing and keeps the text as written', () => {
  const words = '{\n  "id": 1\n}';
  render(<><Text testID="kept" preserveLines>{words}</Text><Text testID="plain">{words}</Text></>);
  const kept = screen.getByTestId('kept');
  expect(kept.textContent).toBe(words);
  expect(kept).not.toHaveAttribute('preservelines');
  expect(kept.getAttribute('style')).toBe(screen.getByTestId('plain').getAttribute('style'));
  expect(kept.className).toBe(screen.getByTestId('plain').className);
  expect(window.getComputedStyle(kept).whiteSpace).toBe('pre-wrap');
});

it('leaves one line to truncate', () => {
  render(<Text testID="cut" preserveLines truncate>{'a\nb'}</Text>);
  expect(window.getComputedStyle(screen.getByTestId('cut')).whiteSpace).toBe('nowrap');
});
