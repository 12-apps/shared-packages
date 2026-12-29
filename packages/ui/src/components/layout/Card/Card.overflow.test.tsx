import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';

const overflowOf = (props: Partial<React.ComponentProps<typeof Card>>): string => {
  render(
    <Card dataTestId="card" {...props}>
      x
    </Card>,
  );
  return window.getComputedStyle(screen.getByTestId('card')).overflow;
};

describe('Card overflow (web)', () => {
  it('clips its children to its corners unless told otherwise', () => {
    expect(overflowOf({})).toBe('hidden');
  });

  it('lets a child paint past its edge with overflow="visible"', () => {
    expect(overflowOf({ overflow: 'visible' })).toBe('visible');
  });

  it("still yields to the caller's sx", () => {
    expect(overflowOf({ overflow: 'visible', sx: { overflow: 'auto' } })).toBe('auto');
  });
});
