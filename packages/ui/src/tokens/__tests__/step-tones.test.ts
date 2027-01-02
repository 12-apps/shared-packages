import { createTheme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { inkPair } from '../ink';
import { stepDigit, stepDisabledInk } from '../step-tones';

const night = createTheme({ palette: { mode: 'dark' } });

/** The ink a hovered done or current step takes over a host's own `primary.dark`. */
const hovered = (fill: string, lightInk = '#fff') => stepDigit(night, fill, lightInk, { inks: inkPair(night), off: true });

describe('stepDigit, as the fill leaves it', () => {
  it('scores the translucent dark ink as it paints, not as solid black', () => {
    // White reads 4.49:1 on this blue; the 87% black paints at 4.33:1.
    expect(hovered('#0077dd')).toBe('#fff');
  });

  it('takes the dark ink where it paints better', () => {
    expect(hovered('#90caf9')).toBe(inkPair(night).dark);
  });

  it('leaves light mode with the ink it was given', () => {
    const day = createTheme();
    expect(stepDigit(day, '#90caf9', '#fff', { inks: inkPair(day), off: true })).toBe('#fff');
  });

  it('keeps the ink over a fill it cannot read', () => {
    expect(hovered('tomato')).toBe('#fff');
  });
});

describe('stepDisabledInk', () => {
  const withText = (text: { secondary: string; disabled: string }) =>
    createTheme({ palette: { mode: 'dark', text } });

  it('leaves light mode with the disabled ink', () => {
    const day = createTheme();
    expect(stepDisabledInk(day)).toBe(day.palette.text.disabled);
  });

  it('keeps a light disabled ink that is under the night floor (FUT-8133)', () => {
    // A light storefront theme's pair: 2.45:1, and it has to stay looking disabled.
    const day = createTheme({
      palette: { text: { disabled: 'rgb(138, 144, 151)' }, grey: { 300: 'rgb(219, 225, 232)' } },
    });
    expect(stepDisabledInk(day)).toBe('rgb(138, 144, 151)');
  });

  it('keeps a disabled ink that shows on the night fill', () => {
    expect(stepDisabledInk(night)).toBe(night.palette.text.disabled);
  });

  it('takes the muted ink where the disabled one is under 2.5:1', () => {
    expect(stepDisabledInk(withText({ secondary: '#959996', disabled: '#646764' }))).toBe('#959996');
  });

  it('takes a body ink where the muted one is under it too', () => {
    expect(stepDisabledInk(withText({ secondary: '#555555', disabled: '#505050' }))).toBe('#fff');
  });

  it('keeps the disabled ink it cannot read', () => {
    expect(stepDisabledInk(withText({ secondary: '#999999', disabled: 'tomato' }))).toBe('tomato');
  });
});
