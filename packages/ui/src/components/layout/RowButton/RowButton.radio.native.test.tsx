import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { RowButton } from './RowButton.native';
import { readsWhenOffAs } from '../../../platform/takes-no-press';

/** `role="radio"` and `checked` on the native row (FUT-8509). */
it.each([
  [{ checked: true }, 'true'],
  [{ checked: false }, 'false'],
  [{}, 'false'],
  [{ checked: true, pressed: true }, 'true'],
])('is a radio, %j as checked %s, never a toggle', (props, checked) => {
  render(<RowButton aria-label="Large" role="radio" onClick={() => {}} {...props} />);
  const row = screen.getByRole('radio', { name: 'Large' });
  expect(row).toHaveAttribute('aria-checked', checked);
  expect(row).not.toHaveAttribute('aria-pressed');
  expect(row).not.toHaveAttribute('aria-selected');
});

it('is a button with no checked state when the role is unset', () => {
  render(<RowButton aria-label="Large" checked onClick={() => {}} />);
  expect(screen.getByRole('button', { name: 'Large' })).not.toHaveAttribute('aria-checked');
  expect(screen.queryByRole('radio')).toBeNull();
});

it('reads the same under a tooltip while it is off', () => {
  expect(readsWhenOffAs(<RowButton aria-label="Large" role="radio" checked disabled onClick={() => {}} />)).toEqual({ role: 'radio', 'aria-checked': true });
  expect(readsWhenOffAs(<RowButton aria-label="Large" role="radio" current disabled onClick={() => {}} />)).toEqual({ role: 'radio', 'aria-checked': false, 'aria-selected': true });
  expect(readsWhenOffAs(<RowButton aria-label="Large" checked disabled onClick={() => {}} />)).toEqual({});
});
