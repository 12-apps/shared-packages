import type { InputVariant } from './Input.base';
import { decomposeColor, recomposeColor } from '../../../tokens/color';
import type { DisabledGround } from '../../../tokens/disabled-field';
import { fainter, huesGiving, tintGiving } from '../../../tokens/field-tint';
import { glassOf } from '../../../tokens/glass';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx } from '../../../tokens/field-height.core';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { fillOf, type Paints, wordOnPaint } from '../../../tokens/painted-ground';
import { type PaintedRole, roleTyped, roleWash } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import { SIZE_VALUES, type SizeValue } from '../../../tokens/vocabulary';

/**
 * THE NUMBERS BOTH `Input` RENDERERS DRAW WITH.
 *
 * `Input.styles.ts` (web, emotion over MUI's `TextField`) and
 * `Input.native.tsx` (React Native) read this one table. The web turns the px
 * into the padding shorthands and rem it has always emitted; native uses the
 * numbers as they are.
 *
 * Two kinds of number live here, and the difference matters:
 *
 *  - the ones `Input.styles.ts` writes itself — the size overrides, the glow,
 *    the pulse, the glass and gradient alphas, the filled wash;
 *  - the ones MUI supplies UNDER those overrides — `OutlinedInput`'s
 *    `16.5px 14px`, `InputBase`'s 23px line box, `FormHelperText`'s 3px lift.
 *    The web never writes them, but it draws them, so a native field that
 *    wants the same box has to know them. They are MUI 6.5's own values,
 *    copied with their source named; a host that re-themes MUI's components
 *    moves the web only, which the parity ledger records.
 */

export interface InputInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** MUI gives a text field two heights; the house scale has five. */
export type MuiInputSize = 'small' | 'medium';
export type MuiInputVariant = 'outlined' | 'filled' | 'standard';

/** Our five variants map onto MUI's three; `glass` and `gradient` restyle an outline. */
export const muiVariantFor = (variant: InputVariant): MuiInputVariant => {
  switch (variant) {
    case 'underline':
      return 'standard';
    case 'glass':
    case 'gradient':
      return 'outlined';
    default:
      return variant;
  }
};

/**
 * Which of MUI's two densities each step asks for — its label offsets and
 * helper-text lift. The HEIGHT is not MUI's: every outlined step is drawn at
 * the theme's field height (`tokens/field-height`), which puts `md` at MUI's
 * small 40px, so `md` takes the small density with it.
 */
export const INPUT_MUI_SIZE: Record<SizeValue, MuiInputSize> = {
  xs: 'small',
  sm: 'small',
  md: 'small',
  lg: 'medium',
  xl: 'medium',
};

/**
 * The horizontal inset of the steps that have their own, and — for `filled` and
 * `underline`, which are not drawn at the field height — their vertical one.
 * An outlined-family field takes its vertical inset from the field height
 * instead ({@link inputPadding}).
 */
export const INPUT_SIZE_OVERRIDES: Partial<Record<SizeValue, { vertical: number; horizontal: number }>> = {
  xs: { vertical: 6, horizontal: 10 },
  lg: { vertical: 16, horizontal: 14 },
  xl: { vertical: 20, horizontal: 16 },
};

/**
 * MUI's own input padding per variant and height (`OutlinedInput`,
 * `FilledInput`, `InputBase`). The filled insets are lopsided because the
 * floating label sits inside the box on the web.
 */
export const MUI_INPUT_PADDING: Record<MuiInputVariant, Record<MuiInputSize, InputInset>> = {
  outlined: {
    small: { top: 8.5, right: 14, bottom: 8.5, left: 14 },
    medium: { top: 16.5, right: 14, bottom: 16.5, left: 14 },
  },
  filled: {
    small: { top: 21, right: 12, bottom: 4, left: 12 },
    medium: { top: 25, right: 12, bottom: 8, left: 12 },
  },
  standard: {
    small: { top: 1, right: 0, bottom: 5, left: 0 },
    medium: { top: 4, right: 0, bottom: 5, left: 0 },
  },
};

/** The variants drawn at the theme's field height: the outline and the two that restyle it. */
const AT_FIELD_HEIGHT: Record<InputVariant, boolean> = {
  outlined: true,
  glass: true,
  gradient: true,
  filled: false,
  underline: false,
};

/**
 * The inset the value is drawn at.
 *
 * An outlined-family field is the theme's field height tall, so its vertical
 * inset is whatever centres the 23px line in that height; its horizontal inset
 * is the size override's, or MUI's 14px. `filled` and `underline` keep their
 * own heights — their label sits inside the box — so they keep MUI's insets.
 */
export function inputPadding(
  variant: InputVariant,
  size: SizeValue,
  fieldHeight: number = DEFAULT_FIELD_HEIGHT,
): InputInset {
  const override = INPUT_SIZE_OVERRIDES[size];
  if (AT_FIELD_HEIGHT[variant]) {
    const vertical = (fieldHeightPx(fieldHeight, size) - INPUT_LINE_HEIGHT) / 2;
    const horizontal = override?.horizontal ?? MUI_INPUT_PADDING.outlined.small.left;
    return { top: vertical, right: horizontal, bottom: vertical, left: horizontal };
  }
  if (override) {
    return {
      top: override.vertical,
      right: override.horizontal,
      bottom: override.vertical,
      left: override.horizontal,
    };
  }
  return MUI_INPUT_PADDING[muiVariantFor(variant)][INPUT_MUI_SIZE[size]];
}

/** `theme.typography.body1` and `InputBase`'s `lineHeight: '1.4375em'`, in px. */
export const INPUT_FONT_SIZE = 16;
export const INPUT_LINE_HEIGHT = 23;

/** MUI's `::placeholder` opacity, which multiplies the ink's own alpha. */
export const PLACEHOLDER_OPACITY = { light: 0.42, dark: 0.5 } as const;

/**
 * An ink faded by an opacity, for a placeholder.
 *
 * `alpha()` REPLACES an alpha channel, and `text.primary` already carries one
 * (`rgba(0, 0, 0, 0.87)`), so `alpha(ink, 0.42)` would be a different grey from
 * the one the browser composites. React Native has no per-placeholder opacity —
 * only `placeholderTextColor` — so the multiplication happens here.
 */
export function fadedInk(ink: string, opacity: number): string {
  const { type, values } = decomposeColor(ink);
  const [first = 0, second = 0, third = 0, own = 1] = values;
  return recomposeColor({
    type: type.startsWith('hsl') ? 'hsla' : 'rgba',
    values: [first, second, third, own * opacity],
  });
}

/** The placeholder's colour: the quiet ink of a word, and on a disabled field the field's ink faded by MUI's opacity. */
export function placeholderInk(theme: UiTheme, disabled = false, paints: Paints = []): string {
  if (!disabled) return wordOnPaint(theme, theme.palette.text.secondary, paints);
  return fadedInk(
    theme.palette.text.primary,
    theme.mode === 'dark' ? PLACEHOLDER_OPACITY.dark : PLACEHOLDER_OPACITY.light,
  );
}

/** The outline: 1px at rest, 2px focused, as MUI's `notchedOutline` draws it. */
export const INPUT_BORDER = { rest: 1, focused: 2 } as const;

/** `FilledInput`'s and `Input`'s resting underline, MUI's own two greys. */
export const UNDERLINE_COLOR = {
  light: glassOf({ color: ABSOLUTE_INK.black, share: 0.42 }),
  dark: glassOf({ color: ABSOLUTE_INK.white, share: 0.7 }),
} as const;

/**
 * The label. It floats into the border on the web and sits above the field on
 * native, but it is the SAME label: 16px body type at MUI's shrunk scale, and
 * left-aligned with the value it names ({@link inputPadding}'s `left`).
 *
 * The 4px gap is MUI's own: a standard field puts 16px between the control's
 * top and the input, and the shrunk label's 12px line box takes the first 12.
 */
export const INPUT_LABEL = { scale: 0.75, gap: 4 } as const;

/** `FormHelperText`: `theme.typography.caption` lifted 3px, inset 14px when contained. */
export const HELPER_TEXT = {
  fontSize: 12,
  lineHeight: 1.66,
  marginTop: 3,
  marginTopSmall: 4,
  marginHorizontal: 14,
} as const;

/** `InputAdornment`: 8px between the glyph and the value, on whichever side it is. */
export const ADORNMENT_GAP = 8;

/** `loading`: the field fades and MUI's 20px `CircularProgress` takes the end slot. */
export const INPUT_LOADING = { opacity: 0.7, spinnerSize: 20 } as const;

/** `glow`: a halo of the primary hue, wider and stronger while focused. */
export const INPUT_GLOW = {
  rest: { blur: 15, alpha: 0.3 },
  focused: { blur: 20, alpha: 0.5 },
} as const;

/**
 * `pulse`: a bar behind the field, fading outward every two seconds. Its height
 * and corner are the field's own — the theme's field height and radius.
 */
export const INPUT_PULSE = {
  opacity: 0.3,
  ms: 2000,
  spread: 10,
} as const;

/** `floating`: where the label rests and where it shrinks to, on the web. */
export const FLOATING_LABEL = {
  rest: { x: 14, y: 16 },
  shrink: { x: 14, y: -9 },
  scale: 0.75,
  paddingX: 4,
} as const;

/** `glass`: a wash of paper under a blur, brighter as the field is engaged. */
export const INPUT_GLASS = {
  background: { rest: 0.1, hover: 0.15, focused: 0.2 },
  blur: 20,
  hoverBorderAlpha: 0.3,
  focusRing: { width: 2, alpha: 0.1 },
} as const;

/** What a field's own tint reads of a theme: MUI's on the web, `UiTheme` on native. */
type TintedTheme = Parameters<typeof tintGiving>[0] & { palette: { background: { paper: string }; action: { hover: string }; primary: PaintedRole; secondary: PaintedRole } };

type TintState = 'rest' | 'hover' | 'focused' | 'disabled';

/** `colour` as the tint of one state; `disabled` is the colour of the theme at rest, which its disabled inks were read on ({@link disabledGround}). */
const tintOf = (theme: TintedTheme, colour: string, shares: Record<Exclude<TintState, 'disabled'>, number>, state: TintState): string =>
  state === 'disabled' ? glassOf({ color: colour, share: shares.rest }) : glassOf({ color: tintGiving(theme, colour, Object.values(shares)), share: shares[state] });

/** What a `glass` field paints in one state, on either renderer. */
export const glassTint = (theme: TintedTheme, state: TintState): string => tintOf(theme, theme.palette.background.paper, INPUT_GLASS.background, state);

/** `gradient`: a 135° fill between the two brand hues, inside a 2px masked ring. */
export const INPUT_GRADIENT = {
  angleDeg: 135,
  fill: { rest: 0.1, hover: 0.15, focused: 0.2 },
  /** On a paper, which can be lighter than the theme's own, the outline tells the state and the fill deepens half as far. */
  fillOnPaper: { hover: 0.125, focused: 0.15 },
  borderWidth: 2,
  /**
   * The native ring while focused (FUT-8116). A tone's `.dark` shade is 1.13:1
   * to 1.35:1 against its `.main` (danger and warning, both modes), so in a
   * tone the shade alone marks no focus anyone can see: the ring thickens by
   * a pixel, as `glass` does, and the inset gives that pixel back.
   */
  focusedBorderWidth: 3,
} as const;

/** `filled`: MUI's own grey replaced by a wash of `action.hover`. */
export const FILLED_WASH = { rest: 0.04, hover: 0.08, focused: 0.12 } as const;

/** The grey a `filled` field paints in one state, on either renderer. */
export const filledTint = (theme: TintedTheme, state: TintState): string => tintOf(theme, theme.palette.action.hover, FILLED_WASH, state);

type Stops = [string, string];

/**
 * The two ends of the theme's own fill at `share`. On the page they are the hues themselves, so the fill deepens with the share as a field is
 * hovered and focused: a solved wash is one opaque colour at every share. Inside a filled `Box` they are that wash, and the outline tells the state.
 */
const washes = (theme: TintedTheme, share: number): Stops => {
  const tint = fillOf(theme) ? roleWash : roleTyped;
  return [tint(theme.palette.primary, share), tint(theme.palette.secondary, share)];
};

/** The part of its fill a gradient field keeps on the fill of the `Box` around: the two hues are what it is known by, so both keep the same one. */
const gradientPart = (theme: TintedTheme): number => huesGiving(theme, Object.values(INPUT_GRADIENT.fill).map((share) => washes(theme, share)));

/** The two ends of the fill a `gradient` field paints in one state, or at a `share` of its own, each a tint a word can lie on. React Native draws the first. */
export const gradientStops = (theme: TintedTheme, state: Exclude<TintState, 'disabled'>, share: number = INPUT_GRADIENT.fill[state]): Stops => {
  const [from, to] = washes(theme, share);
  const part = gradientPart(theme);
  return [fainter(from, part), fainter(to, part)];
};

/** A disabled gradient lies on the see-through tint its inks were read on, since a solved tint is opaque and they fade into it. It gives way as the other states do. */
const disabledStops = (theme: TintedTheme): DisabledGround => {
  const own = [theme.palette.primary, theme.palette.secondary].map(({ main }) => glassOf({ color: main, share: INPUT_GRADIENT.fill.rest }));
  const part = gradientPart(theme);
  return { own, given: own.map((stop) => fainter(stop, part)) };
};

/** What a disabled field of `variant` lies on: the tint of the theme, and the one its other states gave way to. */
export const disabledGround = (theme: TintedTheme, variant?: InputVariant): DisabledGround => {
  if (variant === 'gradient') return disabledStops(theme);
  if (variant !== 'glass' && variant !== 'filled') return { own: [], given: [] };
  const tint = variant === 'glass' ? glassTint : filledTint;
  return { own: [tint(theme, 'disabled')], given: [tint(theme, 'rest')] };
};

/**
 * The props the web spreads onto the `TextField` for a size: MUI's density, and
 * the horizontal inset of the steps that have their own. The HEIGHT is not
 * here — `Input.tsx` draws every outlined step at the theme's field height.
 */
export interface InputSizeProps {
  size: MuiInputSize;
  sx?: { '& .MuiInputBase-input': { paddingLeft: string; paddingRight: string } };
}

const sizeProps = (size: SizeValue): InputSizeProps => {
  const override = INPUT_SIZE_OVERRIDES[size];
  return {
    size: INPUT_MUI_SIZE[size],
    ...(override
      ? {
          sx: {
            '& .MuiInputBase-input': {
              paddingLeft: `${override.horizontal}px`,
              paddingRight: `${override.horizontal}px`,
            },
          },
        }
      : {}),
  };
};

export const SIZE_MAP: Record<SizeValue, InputSizeProps> = Object.fromEntries(
  SIZE_VALUES.map((size) => [size, sizeProps(size)]),
) as Record<SizeValue, InputSizeProps>;
