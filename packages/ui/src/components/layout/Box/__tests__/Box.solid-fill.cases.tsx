import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { inkOf } from './Box.fill-words.cases';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

const SIGNALS = ['danger', 'warning', 'success', 'info'] as const;
type Signal = (typeof SIGNALS)[number];
const MODES = ['light', 'dark'] as const;
const LEVELS = [4.5, 7] as const;

/** A typed role between the two numbers: its white label makes 4.5 and not 7. */
const TYPED = '#c0392b';
const TYPED_PAINT = 'rgb(192, 57, 43)';

/** What `bgStep="solid"` paints, with the stock roles. */
const PAINTED = {
  light: { danger: 'rgb(211, 47, 47)', warning: 'rgb(237, 108, 2)', success: 'rgb(46, 125, 50)', info: 'rgb(2, 136, 209)' },
  dark: { danger: 'rgb(244, 67, 54)', warning: 'rgb(255, 167, 38)', success: 'rgb(102, 187, 106)', info: 'rgb(41, 182, 246)' },
} as const;

const CASES = MODES.flatMap((mode) =>
  LEVELS.flatMap((text) =>
    SIGNALS.flatMap((role) => [
      [role, 'stock', mode, text, PAINTED[mode][role], createUiTheme({ mode, contrast: { text } })] as const,
      [role, 'typed', mode, text, TYPED_PAINT, createUiTheme({ mode, contrast: { text }, palette: { [role]: TYPED } })] as const,
    ])),
);

/**
 * THE SOLID FILL OF A SIGNAL DOES NOT MOVE WITH THE NUMBER ASKED OF TEXT (FUT-8236).
 *
 * At contrast 7 a fill calculated for its own label turns darker or lighter under the words that other parts write on the
 * `Box` in the inks the theme typed, and these then read lower than before. So the ground stays, and the ink on it is
 * the one that is calculated: it makes the number, or the best that black or white makes there.
 */
export function solidFillCases(renderer: string, boxed: (theme: UiTheme, role: Signal) => React.ReactElement): void {
  describe(`the solid fill of a signal, ${renderer}`, () => {
    it.each(CASES)('%s, %s, %s at %s, is painted %s, and its own word reads on it', (role, _, _mode, text, painted, theme) => {
      render(boxed(theme, role));
      const ground = getComputedStyle(screen.getByTestId('box')).backgroundColor;
      const ink = inkOf(screen.getByTestId('word'));
      cleanup();
      expect(ground).toBe(painted);
      const best = Math.max(...['#ffffff', '#000000'].map((shade) => exactSeen(shade, ground)));
      expect(exactSeen(inkOn(ink, ground), ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(Math.min(text, best) - 0.01);
    });
  });
}
