import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { RowButton } from './RowButton';

/** `role="radio"` and `checked` on the web row (FUT-8509). */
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
});

it('presses as any row does', async () => {
  const onClick = vi.fn();
  render(<RowButton aria-label="Large" role="radio" onClick={onClick} />);
  fireEvent.click(screen.getByRole('radio'));
  await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
});
