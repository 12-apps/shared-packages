import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { webDisabledGround } from './Input.disabled-ground';
import {
  disabledGround,
  fadedInk,
  filledTint,
  type FILLED_WASH,
  FLOATING_LABEL,
  glassTint,
  gradientStops,
  INPUT_BORDER,
  INPUT_GLASS,
  INPUT_GLOW,
  INPUT_GRADIENT,
  INPUT_PULSE,
  PLACEHOLDER_OPACITY,
} from './Input.metrics';
import type { InputProps } from './Input.types';
import { ON_PAPER } from './gradient-on-paper';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';

import { type DisabledGround, disabledFieldInk, disabledFieldTints } from '../../../tokens/disabled-field';
import { fieldEdge } from '../../../tokens/field-edge';
import { FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { fieldRadius } from '../../../tokens/field-radius';
import { absoluteInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { edgeOnPaint, fillOf, gradientSeen, iconOnPaint, labelOnPaint, type Paints, wordOnPaint } from '../../../tokens/painted-ground';
import { type PaintedRole, roleGradient, roleHalo, roleLine, roleMark, roleWord } from '../../../tokens/role-paint';
import type { SizeValue } from '../../../tokens/vocabulary';
import { wordHere } from '../../../tokens/words-on-fill';

type InputVariant = NonNullable<InputProps['variant']>;

// The numbers below all come from `./Input.metrics`, which the native renderer
// reads too — see its header for why MUI's own values are in there as well.
export { muiVariantFor, SIZE_MAP } from './Input.metrics';

// The pulse ring, its spread through the theme's type scale.
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, INPUT_PULSE.spread)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

export const glowStyles = (theme: Theme): CSSObject => ({
  '& .MuiInputBase-root': {
    boxShadow: `0 0 ${rem(theme, INPUT_GLOW.rest.blur)} ${roleHalo(theme.palette.primary, INPUT_GLOW.rest.alpha)}`,
    '&.Mui-focused': {
      boxShadow: `0 0 ${rem(theme, INPUT_GLOW.focused.blur)} ${roleHalo(theme.palette.primary, INPUT_GLOW.focused.alpha)}`,
    },
  },
});

// A bar behind the field rather than a border on it, so it can pulse outward
// without the input resizing.
export const pulseStyles = (theme: Theme, size: SizeValue = 'md'): CSSObject => ({
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '0',
    right: '0',
    height: fieldHeight(theme, size),
    transform: 'translateY(-50%)',
    borderRadius: fieldRadius(theme),
    backgroundColor: theme.palette.primary.main,
    opacity: INPUT_PULSE.opacity,
    animation: `${pulseAnimation(theme)} ${INPUT_PULSE.ms / 1000}s infinite`,
    pointerEvents: 'none',
    zIndex: -1,
  },
});

export const floatingLabelStyles = (theme: Theme): CSSObject => ({
  '& .MuiInputLabel-root': {
    transform: `translate(${rem(theme, FLOATING_LABEL.rest.x)}, ${rem(theme, FLOATING_LABEL.rest.y)}) scale(1)`,
    '&.MuiInputLabel-shrink': {
      transform: `translate(${rem(theme, FLOATING_LABEL.shrink.x)}, ${rem(theme, FLOATING_LABEL.shrink.y)}) scale(${FLOATING_LABEL.scale})`,
      backgroundColor: theme.palette.background.paper,
      padding: `0 ${rem(theme, FLOATING_LABEL.paddingX)}`,
    },
  },
});

/**
 * The field's corner: the theme's one field radius (see `tokens/field-radius`).
 * `filled` rounds its top two only — its bottom edge is the underline — and
 * `underline` none, which is how MUI draws those two variants.
 */
export const inputRadiusStyles = (theme: Theme, variant?: InputVariant): CSSObject => {
  if (variant === 'underline') return {};
  const radius = fieldRadius(theme);
  if (variant === 'filled') return { borderTopLeftRadius: radius, borderTopRightRadius: radius };
  return { borderRadius: radius };
};

/** The tint of a disabled field, where the one of its other states gave way. Written after them. */
export const disabledTint = (theme: Theme, variant: InputVariant): CSSObject => {
  const ground = webDisabledGround(theme, variant);
  return ground.own[0] === ground.given[0] ? {} : { '&.Mui-disabled': { backgroundColor: disabledFieldTints(theme, ground)[0] } };
};

/** The words, the marks and the edge of a disabled field on a tint that gave way: each reads there what MUI's own ink read on the tint of the theme. Nothing anywhere else. */
export const disabledWordStyles = (theme: Theme, ground: DisabledGround, floating?: boolean): CSSObject => {
  const tints = disabledFieldTints(theme, ground);
  if (tints === ground.own || tints.join() === ground.own.join()) return {};
  const { text, action, mode } = theme.palette;
  const held = (ink: string, word?: Parameters<typeof disabledFieldInk>[3]): string => disabledFieldInk(theme, ink, ground, word);
  return {
    '& .MuiInputBase-root.Mui-disabled': { color: held(text.disabled) },
    '& .MuiInputBase-input.Mui-disabled': {
      WebkitTextFillColor: held(text.disabled),
      '&::placeholder': { WebkitTextFillColor: held(fadedInk(text.disabled, PLACEHOLDER_OPACITY[mode])), opacity: 1 },
    },
    '& .MuiInputLabel-root.Mui-disabled': { color: held(text.disabled, { straddles: true }) },
    ...(floating ? { '& .MuiInputLabel-shrink.Mui-disabled': { color: text.disabled } } : {}),
    '& .Mui-disabled > .MuiInputAdornment-root': { color: held(action.active) },
    '& .Mui-disabled > .MuiInputAdornment-root > .MuiTypography-root, & .Mui-disabled > .MuiInputAdornment-root .MuiTypography-body2': { color: held(text.secondary) },
    '& .MuiSelect-icon.Mui-disabled, & .MuiAutocomplete-popupIndicator.Mui-disabled, & .MuiIconButton-root.Mui-disabled': { color: held(action.disabled, { as: 'nonText' }) },
    '& .MuiOutlinedInput-root.Mui-disabled fieldset': { borderColor: held(action.disabled, { as: 'nonText', straddles: true }) },
  };
};

/** The glass focus ring: `role`'s halo round the notched outline, which marks the focus itself ({@link outlinedStyles}). */
const glassRing = (theme: Theme, role: PaintedRole): CSSObject => ({
  filter: `drop-shadow(0 0 ${rem(theme, INPUT_GLASS.focusRing.width)} ${roleHalo(role, INPUT_GLASS.focusRing.alpha)})`,
});

/**
 * `glass`: a wash of paper under a blur. Its edge is MUI's notched outline,
 * the `fieldset` that leaves a gap for the floated label; the root keeps its
 * 1px border for the box's size but draws it transparent. Until FUT-8116 the
 * root drew its own border and a `boxShadow` ring, straight through the label
 * and in primary even on an error field. The ring is now a `drop-shadow` on the
 * fieldset, so it stops at the notch, and takes the field's tone.
 */
const glassStyles = (theme: Theme, warning?: boolean): CSSObject => ({
  backgroundColor: glassTint(theme, 'rest'),
  backdropFilter: `blur(${rem(theme, INPUT_GLASS.blur)})`,
  border: `${FIELD_BORDER_WIDTH}px solid transparent`,
  '&:hover': {
    backgroundColor: glassTint(theme, 'hover'),
  },
  '&.Mui-focused': {
    backgroundColor: glassTint(theme, 'focused'),
    '& fieldset': glassRing(theme, warning ? theme.palette.warning : theme.palette.primary),
  },
  '&.Mui-focused.Mui-error fieldset': glassRing(theme, theme.palette.error),
  ...disabledTint(theme, 'glass'),
});

/** The edge of a field under the pointer or focused, on what it paints then. */
export const activeEdge = (theme: Theme, paints: Paints = [], typed = theme.palette.primary.main): string =>
  edgeOnPaint(theme, roleMark(theme, theme.palette.primary), paints, typed);

export const inputBaseStyles = (theme: Theme, variant?: InputVariant, warning?: boolean): CSSObject => {
  switch (variant) {
    case 'glass':
      return glassStyles(theme, warning);
    case 'underline':
      return {
        '&:before': {
          borderBottomColor: edgeOnPaint(theme, fieldEdge(theme)),
        },
        '&:hover:not(.Mui-disabled):before': {
          borderBottomColor: activeEdge(theme),
        },
        '&:after': {
          borderBottomColor: activeEdge(theme),
        },
        ...(fillOf(theme) ? { '&.Mui-error:not(.Mui-disabled)::before, &.Mui-error:not(.Mui-disabled)::after': { borderBottomColor: errorEdge(theme, []) } } : {}),
      };
    case 'gradient':
      return gradientStyles(theme);
    default:
      return {};
  }
};

/** The tint of a disabled gradient field ({@link disabledGround}). Written after the tint of every other state, and in the same box: the `background` shorthand would paint it under the border too. */
export const disabledGradient = (theme: Theme): CSSObject => ({
  '&.Mui-disabled': { backgroundImage: roleGradient(INPUT_GRADIENT.angleDeg, ...disabledFieldTints(theme, disabledGround(theme, 'gradient'))), backgroundClip: 'padding-box' },
});

/** The 135° fill between the two brand hues, in one state. */
export const gradientFill = (theme: Theme, state: FieldTint, share?: number): string => roleGradient(INPUT_GRADIENT.angleDeg, ...gradientStops(theme, state, share));

/** What a `gradient` field paints otherwise on a paper: its ring stays behind, unseen, and its fill deepens less. */
export const gradientOnPaper = (theme: Theme): CSSObject => ({
  isolation: 'auto',
  '&:hover': { backgroundImage: gradientFill(theme, 'hover', INPUT_GRADIENT.fillOnPaper.hover), backgroundClip: 'padding-box' },
  '&.Mui-focused': { backgroundImage: gradientFill(theme, 'focused', INPUT_GRADIENT.fillOnPaper.focused), backgroundClip: 'padding-box' },
  ...disabledGradient(theme),
});

/** The ring of a focused `gradient` field, a darker shade. On a dark page that alone would near the page, so the fill lies over it. */
const focusedRing = (theme: Theme): string => {
  const { mode, primary, secondary } = theme.palette;
  const ring = roleGradient(INPUT_GRADIENT.angleDeg, primary.dark, secondary.dark);
  return mode === 'dark' && !fillOf(theme) ? `${gradientFill(theme, 'focused')}, ${ring}` : ring;
};

/** The corner of what lies inside the border of a `gradient` field: the field's own would leave the fill showing past it. */
const insideBorder = (theme: Theme): string => `calc(${fieldRadius(theme)}px - ${rem(theme, INPUT_GRADIENT.borderWidth)})`;

/**
 * `gradient`, for the `Input` and the `Select`. Its border is a gradient on a layer of its own masked to a 2px ring, since CSS
 * cannot put one on `border-color`. The fill can be solid, so on the page the field is a stacking context and the ring lies
 * over it. On a paper and in a filled `Box` the ring stays behind, unseen, and the floating label crosses no strong line.
 * Under the pointer and focused, the fill on the page also shows round the ring.
 */
export const gradientStyles = (theme: Theme): CSSObject => ({
  background: gradientFill(theme, 'rest'),
  border: `${rem(theme, INPUT_GRADIENT.borderWidth)} solid transparent`,
  backgroundOrigin: 'border-box',
  backgroundClip: 'padding-box, border-box',
  position: 'relative',
  ...(fillOf(theme) ? {} : { isolation: 'isolate', [ON_PAPER]: gradientOnPaper(theme) }),
  '& .MuiOutlinedInput-notchedOutline': { borderRadius: insideBorder(theme) },
  '&::before': {
    content: '""',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: insideBorder(theme),
    background: roleGradient(INPUT_GRADIENT.angleDeg, theme.palette.primary.main, theme.palette.secondary.main),
    mask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
    maskComposite: 'exclude',
    padding: rem(theme, INPUT_GRADIENT.borderWidth),
    zIndex: -1,
  },
  '&:hover': {
    backgroundImage: gradientFill(theme, 'hover'),
    ...(fillOf(theme) ? {} : { backgroundClip: 'border-box' }),
  },
  '&.Mui-focused': {
    backgroundImage: gradientFill(theme, 'focused'),
    ...(fillOf(theme) ? {} : { backgroundClip: 'border-box' }),
    '&::before': {
      background: focusedRing(theme),
    },
  },
  ...disabledGradient(theme),
});

/**
 * The browser's own controls inside the field (the `type="search"` clear ×, the date and number
 * pickers) drawn for the theme's mode. With no `color-scheme` Chromium draws the light-scheme ×,
 * a dark blue that reads 3.7:1 at most on the dark field (FUT-9251); `dark` makes it draw its light
 * glyph. Set in light too, so a page that declares `color-scheme: dark` cannot flip a light field.
 */
export const browserControlSchemeStyles = (theme: Theme): CSSObject => ({
  '& .MuiInputBase-input': {
    colorScheme: theme.palette.mode,
  },
});

/** The edge of a field in error: a tone of the role that stands out on what the field `paints` and on what lies around. */
export const errorEdge = (theme: Theme, paints: Paints): string => edgeOnPaint(theme, roleLine(theme, theme.palette.error), paints, theme.palette.error.main);

/** The notched outline, inside a filled `Box` on the fill outside it and on what the field of `variant` paints inside. */
export const outlinedStyles = (theme: Theme, variant?: InputVariant): CSSObject => ({
  '& fieldset': {
    borderColor: edgeOnPaint(theme, fieldEdge(theme), [fieldTints(theme, variant, 'rest')]),
  },
  '&:hover fieldset': {
    borderColor: activeEdge(theme, [fieldTints(theme, variant, 'hover')]),
  },
  '&.Mui-focused fieldset': {
    borderColor: activeEdge(theme, [fieldTints(theme, variant, 'focused')]),
    borderWidth: rem(theme, INPUT_BORDER.focused),
  },
  '&.Mui-error fieldset': {
    borderColor: errorEdge(theme, fieldPaints(theme, variant)),
  },
});

/** {@link outlinedStyles} for a field that keeps another edge on the page, with one for a disabled field, which does not answer the pointer. */
export const outlineOnFill = (theme: Theme, variant?: InputVariant): CSSObject =>
  fillOf(theme)
    ? {
        ...outlinedStyles(theme, variant),
        '&.Mui-disabled fieldset': { borderColor: disabledFieldInk(theme, theme.palette.action.disabled, disabledGround(theme, variant), { as: 'nonText', straddles: true }) },
      }
    : {};

/**
 * The label and the helper text of a field in error, as words: MUI writes both in the role's fill. The label stands half on
 * what the field `paints`, and the helper text on what lies around. A disabled field keeps MUI's.
 */
export const errorWordStyles = (theme: Theme, paints: Paints = [], floating?: boolean): CSSObject => {
  const { error } = theme.palette;
  return {
    '& .MuiInputLabel-root.Mui-error:not(.Mui-disabled)': { color: labelOnPaint(theme, roleWord(error), paints, error.main) },
    '& .MuiFormHelperText-root.Mui-error:not(.Mui-disabled)': { color: wordOnPaint(theme, roleWord(error), [], error.main) },
    ...(floating ? { '& .MuiInputLabel-shrink.Mui-error:not(.Mui-disabled)': { color: roleWord(error) } } : {}),
  };
};

/** The states a field paints a tint of its own in. */
type FieldTint = keyof typeof FILLED_WASH;

/** The colours a field of `variant` paints in one state, from the numbers its styles paint it with: one, both ends of the gradient, or none. */
export const fieldTints = (theme: Theme, variant: InputVariant | undefined, state: FieldTint): readonly string[] => {
  switch (variant) {
    case 'filled':
      return [filledTint(theme, state)];
    case 'glass':
      return [glassTint(theme, state)];
    case 'gradient':
      return gradientSeen(gradientStops(theme, state));
    default:
      return [];
  }
};

/** Every colour a field of `variant` paints under its words, at rest, under the pointer and focused: they keep one ink through all three. */
export const fieldPaints = (theme: Theme, variant?: InputVariant): Paints => [
  (['rest', 'hover', 'focused'] as const).flatMap((state) => fieldTints(theme, variant, state)),
];

/**
 * The words of a field with no tone inside a filled `Box`: the value and what sits beside it, icons too, on what the field `paints`,
 * the label half on that, and the helper text on the fill. Anywhere else MUI's own inks are the theme's, so nothing is
 * written. A `floating` label brings a paper of its own when it lifts, and keeps MUI's ink there. A disabled field keeps
 * MUI's; the rules of error and warning win over these, and `FieldLabel` holds the focused label.
 */
const wordsOnFill = (theme: Theme, paints: Paints, floating?: boolean): CSSObject => {
  const { primary, secondary } = theme.palette.text;
  const { active } = theme.palette.action;
  const icon = iconOnPaint(theme, active, paints);
  const [value, side, label, helper] = [wordOnPaint(theme, primary, paints), wordOnPaint(theme, secondary, paints), labelOnPaint(theme, secondary, paints), wordHere(theme, 'secondary')];
  if (value === primary && icon === active && [side, label, helper].every((ink) => ink === secondary)) return {};
  return {
    '& .MuiInputBase-root:not(.Mui-disabled)': { color: value },
    '& .MuiInputBase-root:not(.Mui-disabled) > .MuiInputAdornment-root': { color: icon },
    '& .MuiInputAdornment-root > .MuiIconButton-root:not(.Mui-disabled, [class*="MuiIconButton-color"]), & .MuiAutocomplete-clearIndicator:not(.Mui-disabled), & .MuiAutocomplete-popupIndicator:not(.Mui-disabled)': { color: icon },
    '& .MuiInputBase-root:not(.Mui-disabled) > .MuiInputAdornment-root > .MuiTypography-root': { color: side },
    '& .MuiInputLabel-root:not(.Mui-disabled, .Mui-focused)': { color: label },
    '& .MuiFormHelperText-root:not(.Mui-disabled)': { color: helper },
    ...(floating ? { '& .MuiInputLabel-shrink:not(.Mui-disabled, .Mui-focused)': { color: secondary } } : {}),
  };
};

/** The placeholder is a word in the quiet ink: MUI fades the value's by an opacity that need not read. A disabled field keeps MUI's. */
export const placeholderStyles = (theme: Theme, paints: Paints = [], floating?: boolean): CSSObject => ({
  ...wordsOnFill(theme, paints, floating),
  '& .MuiInputBase-input:not(.Mui-disabled)::placeholder': {
    color: wordOnPaint(theme, theme.palette.text.secondary, paints),
    opacity: 1,
  },
});

/**
 * The warning tone, drawn where `error` draws (the outline, the label, the
 * helper text) and on the filled and standard underlines MUI paints for error.
 * Declared after `outlinedStyles` so it wins hover and focus, as `.Mui-error`
 * does. Never applied while `error` is set: error wins.
 */
export const warningStyles = (theme: Theme, paints: Paints = [], floating?: boolean): CSSObject => {
  const { warning } = theme.palette;
  const line = edgeOnPaint(theme, roleLine(theme, warning), paints, warning.main);
  return {
    '& .MuiOutlinedInput-root fieldset, & .MuiOutlinedInput-root:hover fieldset, & .MuiOutlinedInput-root.Mui-focused fieldset': {
      borderColor: line,
    },
    '& .MuiFilledInput-root::before, & .MuiFilledInput-root::after, & .MuiInput-root::before, & .MuiInput-root::after': {
      borderBottomColor: line,
    },
    '& .MuiInputLabel-root, & .MuiInputLabel-root.Mui-focused, & .MuiInputLabel-root:not(.Mui-disabled)': {
      color: labelOnPaint(theme, roleWord(warning), paints, warning.main),
    },
    '& .MuiFormHelperText-root, & .MuiFormHelperText-root:not(.Mui-disabled)': {
      color: wordOnPaint(theme, roleWord(warning), [], warning.main),
    },
    ...(floating ? { '& .MuiInputLabel-root.MuiInputLabel-shrink:not(.Mui-disabled)': { color: roleWord(warning) } } : {}),
  };
};

/** How the value is set: the three props `Input` shares with `Text`. */
export type ValueType = Pick<InputProps, 'align' | 'weight' | 'tabularNums'>;

/** The value's side, weight and digits, on the `<input>`; what is left out is not declared at all. */
export const valueTypeStyles = ({ align, weight, tabularNums }: ValueType): CSSObject => {
  if (!align && !weight && !tabularNums) return {};
  return {
    '& .MuiInputBase-input': {
      ...(align ? { textAlign: align } : {}),
      ...(weight ? { fontWeight: TEXT_WEIGHTS[weight] } : {}),
      ...(tabularNums ? { fontVariantNumeric: 'tabular-nums' } : {}),
    },
  };
};

export const filledStyles = (theme: Theme): CSSObject => ({
  backgroundColor: filledTint(theme, 'rest'),
  '&:hover': {
    backgroundColor: filledTint(theme, 'hover'),
  },
  '&.Mui-focused': {
    backgroundColor: filledTint(theme, 'focused'),
  },
  ...disabledTint(theme, 'filled'),
});
