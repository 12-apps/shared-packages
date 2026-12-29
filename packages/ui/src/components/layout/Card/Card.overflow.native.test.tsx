import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card.native';

const overflowOf = (props: Partial<React.ComponentProps<typeof Card>>): string => {
  render(
    <Card dataTestId="card" {...props}>
      x
    </Card>,
  );
  return window.getComputedStyle(screen.getByTestId(props.dataTestId ?? 'card')).overflowY;
};

describe('Card overflow (native)', () => {
  it('clips its children to its corners unless told otherwise', () => {
    expect(overflowOf({})).toBe('hidden');
  });

  it('lets a child paint past its edge with overflow="visible", pressable or not', () => {
    expect(overflowOf({ overflow: 'visible' })).toBe('visible');
    expect(overflowOf({ overflow: 'visible', onPress: () => {}, dataTestId: 'pressable' })).toBe('visible');
  });
});
