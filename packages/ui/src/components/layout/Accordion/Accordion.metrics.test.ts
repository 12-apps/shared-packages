import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { ACCORDION_ELEVATION } from './Accordion.metrics';
import { shadowListCss } from '../../../tokens/shadow';

/** The same shadow list whatever the spelling: MUI writes `0px` and zero spreads, `shadowCss` a bare `0` and none. */
const layers = (css: string) =>
  css
    .replace(/\s*,\s*(?=[^()]*(\(|$))/g, '|')
    .split('|')
    .map((layer) => {
      const [lengths, colour] = layer.split('rgba');
      const px = lengths!.trim().split(/\s+/).map(Number.parseFloat);
      return [...px, ...Array<number>(4 - px.length).fill(0), colour!.replace(/\s/g, '')];
    });

describe('ACCORDION_ELEVATION', () => {
  const { shadows } = createTheme();

  it.each([1, 2, 4, 6] as const)("restates MUI's shadows[%i] for native", (step) => {
    const expected = layers(shadows[step]);
    expect(expected).toHaveLength(3);
    expect(layers(shadowListCss(ACCORDION_ELEVATION[step]))).toEqual(expected);
  });
});
