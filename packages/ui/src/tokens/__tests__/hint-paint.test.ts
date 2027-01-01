/** The bubble a drawing explains itself in is MUI's own until the theme declares more than white reads at on it (FUT-8239). */
import { describe, expect, it } from 'vitest';

import { pagesOf, settingTheme } from './contrast-settings';
import { exactSeen } from './measure';
import { hintPaint } from '../hint-paint';
import { neutralTones } from '../neutral-tones';
import { paintedOver } from '../hold-contrast';

describe.each(['light', 'dark'] as const)('hintPaint, %s', (mode) => {
  it('is MUI’s own bubble, to the letter, at the default contrast', () => {
    for (const paints of [[], [['#ffffff', '#000000']]]) {
      expect(hintPaint(settingTheme(mode, 4.5, 3), paints)).toEqual({ backgroundColor: 'rgba(97, 97, 97, 0.92)', color: '#fff' });
    }
  });

  it('is the library’s dark tooltip, whole, where white does not make the number on the grey', () => {
    const theme = settingTheme(mode, 7, 4.5);
    const { backgroundColor, color } = hintPaint(theme);
    const grey = paintedOver(['rgba(97, 97, 97, 0.92)'], pagesOf(theme));
    expect(Math.min(...grey.map((ground) => exactSeen('#fff', ground)))).toBeLessThan(7);
    expect(backgroundColor).toBe(neutralTones(theme).inverseSurface);
    expect(exactSeen(color, backgroundColor)).toBeGreaterThanOrEqual(7);
  });
});
