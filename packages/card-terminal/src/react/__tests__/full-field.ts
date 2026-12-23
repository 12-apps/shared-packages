import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

/**
 * Types one letter at the START of a field that already holds all it may. The
 * keyboard here honours the field's own limit, as a browser does; a change
 * event fired by hand would not.
 */
export async function expectFullFieldRefuses(testId: string, limit: number): Promise<void> {
  const user = userEvent.setup();
  const field = screen.getByTestId<HTMLInputElement>(testId);
  const full = 'N'.repeat(limit - 4) + '4821';
  await user.click(field);
  await user.paste(full);
  await waitFor(() => expect(field.value).toBe(full));

  await user.keyboard('{Home}7');

  expect(field.value).toBe(full);
  expect(field.selectionStart).toBe(0);
}
