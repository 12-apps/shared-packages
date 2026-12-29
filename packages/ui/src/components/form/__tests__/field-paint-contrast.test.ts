import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { resolveContrast } from '../../../tokens/contrast.core';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { otpSlotSx } from '../InputOTP/InputOTP.styles';
import { textColor, type LabelStyleFlags, labelStyles } from '../Label/Label.styles';
import { errorWord, focusRingStyles, getColorFromTheme, paperGlass, placeholderWord } from '../Textarea/Textarea.styles';

/** Any brand: a saturated one, a pale one, a red, a bright green and one near black. */
const SEEDS = ['#6366F1', '#F8D7A8', '#C0392B', '#00C853', '#1B263B'];
const MODES = ['light', 'dark'] as const;
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['default', 'filled', 'outlined', 'glass', 'gradient'] as const;

/** A solved `washInk` can read 6.98 on its `wash` for a declared 7. Goes with FUT-9367's rounding fix. */
const ROUNDING = 0.02;

const solved = (seed: string, mode: 'light' | 'dark', text: number): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary: seed, secondary: '#0F766E', mode, contrast: { text } }) })));

const LABEL: LabelStyleFlags = {
  variant: 'default', size: 'md', color: 'primary', weight: 'regular', transform: 'none', align: 'left', error: false, disabled: false,
  glow: false, pulse: false, ripple: false, srOnly: false, nowrap: false, truncate: false, clickable: false,
};

/** The colours written in a CSS value: a gradient's stops, a shorthand's line. */
const coloursOf = (css: unknown): string[] => String(css).match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? [];
const at = (style: unknown, ...path: string[]): unknown => path.reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], style);

describe.each(MODES.flatMap((mode) => [4.5, 7].flatMap((text) => SEEDS.map((seed) => [mode, text, seed] as const))))(
  'the fields on a solved theme, %s at %s, brand %s',
  (mode, text, seed) => {
    const theme = solved(seed, mode, text);
    const { nonText } = resolveContrast(theme.contrast);
    const { background } = theme.palette;
    const flat = [background.default, background.paper];
    /** The lowest `ink` reads on `layer` over the page and the card, or on the two themselves. */
    const reads = (ink: unknown, layer?: string): number => worstRatio(String(ink), layer ? paintedOver([layer], flat) : flat, 0);

    it.each(ROLES)('writes a Label of every variant in an ink that reads: %s', (color) => {
      for (const variant of VARIANTS) {
        const flags = { ...LABEL, variant, color };
        const ground = at(labelStyles(theme, flags), 'backgroundColor');
        expect(reads(textColor(theme, flags), typeof ground === 'string' ? ground : undefined), variant).toBeGreaterThanOrEqual(text - (variant === 'filled' ? ROUNDING : 0));
      }
    });

    it.each(ROLES)('draws the glyphs of a gradient Label with stops that all read: %s', (color) => {
      const stops = coloursOf(at(labelStyles(theme, { ...LABEL, variant: 'gradient', color }), 'background'));
      expect(stops.length).toBeGreaterThanOrEqual(2);
      for (const stop of stops) expect(reads(stop)).toBeGreaterThanOrEqual(text);
    });

    it('writes a Textarea’s placeholder and error in inks that read, on the box and on glass', () => {
      expect(placeholderWord(theme).opacity).toBe(1);
      for (const share of [0.1, 0.2]) {
        const pane = paperGlass(theme, share);
        expect(reads(placeholderWord(theme, pane).color, pane)).toBeGreaterThanOrEqual(text);
      }
      expect(reads(placeholderWord(theme).color)).toBeGreaterThanOrEqual(text);
      expect(reads(errorWord(theme))).toBeGreaterThanOrEqual(text);
    });

    it.each(ROLES)('draws the focus line of a Textarea and of an OTP slot so it stands out: %s', (color) => {
      const slot = at(otpSlotSx(theme, { customColor: color }), '& .MuiOutlinedInput-root', '&.Mui-focused fieldset', 'borderColor');
      expect(reads(slot)).toBeGreaterThanOrEqual(nonText);
      for (const error of [false, true]) {
        expect(reads(focusRingStyles(theme, getColorFromTheme(theme, color), error).borderColor)).toBeGreaterThanOrEqual(nonText);
      }
    });
  },
);
