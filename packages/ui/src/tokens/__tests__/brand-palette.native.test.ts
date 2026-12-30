import { describe, expect, it } from 'vitest';

import { solveBrandPalette } from '../brand-palette';
import * as native from '../brand-palette.native';
import { solveBrandPalette as solve } from '../brand-palette.whole';

describe('the solver as React Native loads it (FUT-9367)', () => {
  it('is there under its public name and under the native file, and it is the one solver', () => {
    expect(solveBrandPalette).toBe(solve);
    expect(native.solveBrandPalette).toBe(solve);
  });

  it('solves a palette', () => {
    const { primary, contrast } = solveBrandPalette({ primary: '#0F766E', mode: 'dark', contrast: { text: 7 } });
    expect(primary.main).toBe('#0F766E');
    expect(contrast.text).toBe(7);
  });
});
