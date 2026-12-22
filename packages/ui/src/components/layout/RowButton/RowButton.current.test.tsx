import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { RowButton } from './RowButton';

/** `current` on the web row (FUT-8178). */
it('says which row is the open one, and nothing on the others', () => {
  render(
    <>
      <RowButton aria-label="Open" onClick={() => {}} current />
      <RowButton aria-label="Closed" onClick={() => {}} current={false} />
      <RowButton aria-label="Plain" onClick={() => {}} />
    </>,
  );
  const open = screen.getByRole('button', { name: 'Open' });
  expect(open).toHaveAttribute('aria-current', 'true');
  expect(open).not.toHaveAttribute('aria-pressed');
  expect(screen.getByRole('button', { name: 'Closed' })).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('button', { name: 'Plain' })).not.toHaveAttribute('aria-current');
});
