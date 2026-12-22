import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { inkPair } from '../ink';
import { stepInkOver } from '../step-tones';

const night = createTheme({ palette: { mode: 'dark' } });

/** The ink a hovered done or current step takes over a host's own `primary.dark`. */
const hovered = (fill: string, lightInk = '#fff') => stepInkOver(night, fill, lightInk, inkPair(night));

describe('stepInkOver', () => {
  it('scores the translucent dark ink as it paints, not as solid black', () => {
    // White reads 4.49:1 on this blue; the 87% black paints at 4.33:1.
    expect(hovered('#0077dd')).toBe('#fff');
  });

  it('takes the dark ink where it paints better', () => {
    expect(hovered('#90caf9')).toBe(inkPair(night).dark);
  });

  it('leaves light mode with the ink it was given', () => {
    const day = createTheme();
    expect(stepInkOver(day, '#90caf9', '#fff', inkPair(day))).toBe('#fff');
  });

  it('keeps the ink over a fill it cannot read', () => {
    expect(hovered('tomato')).toBe('#fff');
  });
});
