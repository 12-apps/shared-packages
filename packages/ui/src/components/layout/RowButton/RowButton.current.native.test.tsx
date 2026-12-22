import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { RowButton } from './RowButton.native';

/** `current` on the native row (FUT-8178): the selected state, beside `pressed`'s. */
it.each([
  [{ current: true }, 'true', null],
  [{ current: false }, null, null],
  [{}, null, null],
  [{ pressed: true }, 'true', 'true'],
  [{ pressed: false }, 'false', 'false'],
  [{ current: true, pressed: false }, 'true', 'false'],
  [{ current: false, pressed: true }, 'true', 'true'],
])('announces %j as selected %s, pressed %s', (props, selected, pressed) => {
  render(<RowButton aria-label="Row" onClick={() => {}} {...props} />);
  const row = screen.getByRole('button', { name: 'Row' });
  expect(row.getAttribute('aria-selected')).toBe(selected);
  expect(row.getAttribute('aria-pressed')).toBe(pressed);
  expect(row).not.toHaveAttribute('current');
});
