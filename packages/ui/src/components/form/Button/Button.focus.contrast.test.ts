/**
 * A KEYBOARD-FOCUSED BUTTON WITH NO FILL KEEPS ITS LABEL AT AA.
 *
 * MUI's focus pulsate washes the ground under the label with the label's own
 * colour. On the dark theme it took an outline label to 3.92:1. The ring is the
 * cue for these variants, so nothing may be laid under the label. This reads the
 * ink the Button emits, on the page and the paper, through whatever wash
 * `focusRippleFor` still lets MUI paint.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { focusRippleFor, focusRingStyles } from './Button.focus';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
/** MUI's opacity of a ripple at its fullest. */
const PULSATE_OPACITY = 0.3;
const VARIANTS = ['outline', 'text', 'ghost'] as const;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const CASES = VARIANTS.flatMap((variant) => COLORS.map((color) => ({ variant, color })));

describe.each(['light', 'dark'] as const)('an unfilled Button under the keyboard, %s theme', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const { paper, default: page } = theme.palette.background;

  it.each(CASES)('$variant $color: the label makes 4.5:1 on the page and the paper', ({ variant, color }) => {
    const rule = buttonVariantStyles(theme, variant, getColorFromTheme(theme, color), color) as Record<string, unknown>;
    const ink = String(rule.color);

    for (const ground of [page, paper]) {
      const under = focusRippleFor(variant) ? blend(ground, ink, PULSATE_OPACITY) : ground;
      expect(getContrastRatio(ink, under), `${ink} on ${under}`).toBeGreaterThanOrEqual(LABEL);
    }
  });

  it.each(VARIANTS)('%s: draws the ring', (variant) => {
    expect(Object.keys(focusRingStyles(theme, variant))).not.toHaveLength(0);
  });
});
