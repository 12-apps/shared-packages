import { alpha } from '../../../tokens/color';
import { EFFECT_GLOW } from '../../../tokens/effect-glow.core';
import { muiSize } from '../../../tokens/vocabulary';
import type { SizeValue } from '../../../tokens/vocabulary';

import type { CheckboxSize, CheckboxVariant } from './Checkbox.base';

export type { CheckboxSize } from './Checkbox.base';

/**
 * THE NUMBERS BOTH `Checkbox` RENDERERS DRAW WITH.
 *
 * `Checkbox.tsx` (web, emotion over MUI's `Checkbox`) and
 * `Checkbox.native.tsx` (React Native) read this one table. As with the other
 * fields, some of it is what the web writes itself — the two variants' corner
 * treatment, the glow and pulse keyframes, the helper text's inset — and some
 * is what MUI supplies underneath: `SwitchBase`'s 9px padding, `SvgIcon`'s
 * three sizes, and the ink a box is drawn in.
 */

/** MUI's `SwitchBase`: 9px of padding around the glyph, at every size. */
export const CHECKBOX_PADDING = 9;

/**
 * `SvgIcon`'s own three steps. MUI passes the `size` prop straight to the
 * glyph. Typed against {@link CheckboxSize} (declared in `Checkbox.base.ts`,
 * the contract file, since it is part of the public prop type) rather than the
 * other way around, so a step added to one and not the other fails here.
 */
export const CHECKBOX_GLYPH_SIZES: Record<CheckboxSize, number> = { small: 20, medium: 24, large: 35 };

export const glyphSize = (size: CheckboxSize | undefined): number =>
  CHECKBOX_GLYPH_SIZES[size ?? 'medium'] ?? CHECKBOX_GLYPH_SIZES.medium;

/**
 * `size` at the MUI boundary.
 *
 * A `SizeValue` is translated via `muiSize()` — the pattern `Chip`/`Button`/
 * `Carousel` already follow. MUI's own deprecated word (see
 * {@link CheckboxSize}) is passed through UNCHANGED rather than re-derived,
 * so a caller who has not migrated renders at exactly the size it always has —
 * translating it through `muiSize()` too would not change any of the three
 * words' own geometry, but passing it through untouched is the one route that
 * cannot drift from what "unchanged" already means. `undefined` stays
 * `undefined`, so a caller who names no size keeps MUI's own default.
 */
export const resolveCheckboxSize = (
  size: SizeValue | CheckboxSize | undefined,
): CheckboxSize | undefined => {
  if (size === undefined) return undefined;
  if (size === 'small' || size === 'medium' || size === 'large') return size;
  return muiSize(size);
};

/**
 * The three glyphs MUI draws, by state.
 *
 * `@12-apps/ui/icons` generates their paths from the same
 * `@mui/icons-material` package MUI's own `Checkbox` imports them from, so the
 * native box is the web box rather than a hand-drawn square.
 */
export const CHECKBOX_GLYPH = {
  checked: 'CheckBox',
  unchecked: 'CheckBoxOutlineBlank',
  indeterminate: 'IndeterminateCheckBox',
} as const;

/**
 * The corner each variant gives the glyph's box.
 *
 * `rounded` is a circle and `toggle` a 12px radius at 1.2 scale — both applied
 * to the SVG's own box on the web, where they show only through what the box
 * clips. Native gives them the same radius and the same scale.
 */
export const CHECKBOX_VARIANT: Record<CheckboxVariant, { radius?: number | string; scale?: number }> = {
  default: {},
  rounded: { radius: '50%' },
  toggle: { radius: 12, scale: 1.2 },
};

/** The wash a hovered box takes, and the 0.3s every state change runs over. */
export const CHECKBOX_HOVER_ALPHA = 0.1;
export const CHECKBOX_TRANSITION_MS = 300;

/** `loading`: MUI's 20px `CircularProgress`, centred over the box. */
export const CHECKBOX_SPINNER = { size: 20, offset: -10 } as const;

/**
 * `glow` and `pulse` are keyed to MUI's DEFAULT blue rather than the theme's
 * primary. Web reads it from the theme, `uiInk(theme).effectGlow.muiBlue`
 * (`tokens/ink`, FUT-4215), so a host can re-tint it; native, which has no
 * theme to read, keeps `EFFECT_GLOW.muiBlue` (`tokens/effect-glow.core`).
 */
export const CHECKBOX_GLOW = { blur: { from: 5, to: 20 }, alpha: { from: 0.5, to: 0.8 }, ms: 2000 } as const;
export const CHECKBOX_PULSE = { spread: 10, alpha: 0.7, ms: 2000 } as const;

/**
 * The glow's hue at an alpha, as the web's keyframes spell it. `glow` is the
 * host's `uiInk(theme).effectGlow.muiBlue` on the web; native keeps MUI's blue.
 */
export const effectInk = (alphaValue: number, glow: string = EFFECT_GLOW.muiBlue): string =>
  alpha(glow, alphaValue);

/** `FormControlLabel`: flush left, its label at MUI's `body2` size. */
export const CHECKBOX_LABEL = { marginLeft: 0, fontSize: 14 } as const;

/** `FormHelperText`: four spacing units in, half a unit down. */
export const CHECKBOX_HELPER = { marginLeftUnits: 4, marginTopUnits: 0.5, fontSize: 12, lineHeight: 1.66 } as const;
