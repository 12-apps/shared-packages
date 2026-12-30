import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  FILLED_WASH,
  FLOATING_LABEL,
  INPUT_BORDER,
  INPUT_GLASS,
  INPUT_GLOW,
  INPUT_GRADIENT,
  INPUT_PULSE,
} from './Input.metrics';
import type { InputProps } from './Input.types';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';

import { fieldEdge } from '../../../tokens/field-edge';
import { FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { fieldRadius } from '../../../tokens/field-radius';
import { glassOf } from '../../../tokens/glass';
import { absoluteInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleHalo, roleLine, roleMark, roleWash, roleWord } from '../../../tokens/role-paint';
import type { SizeValue } from '../../../tokens/vocabulary';
import { heldOnFill, wordHere } from '../../../tokens/words-on-fill';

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
  backgroundColor: glassOf({ color: theme.palette.background.paper, share: INPUT_GLASS.background.rest }),
  backdropFilter: `blur(${rem(theme, INPUT_GLASS.blur)})`,
  border: `${FIELD_BORDER_WIDTH}px solid transparent`,
  '&:hover': {
    backgroundColor: glassOf({ color: theme.palette.background.paper, share: INPUT_GLASS.background.hover }),
  },
  '&.Mui-focused': {
    backgroundColor: glassOf({ color: theme.palette.background.paper, share: INPUT_GLASS.background.focused }),
    '& fieldset': glassRing(theme, warning ? theme.palette.warning : theme.palette.primary),
  },
  '&.Mui-focused.Mui-error fieldset': glassRing(theme, theme.palette.error),
});

export const inputBaseStyles = (theme: Theme, variant?: InputVariant, warning?: boolean): CSSObject => {
  switch (variant) {
    case 'glass':
      return glassStyles(theme, warning);
    case 'underline':
      return {
        '&:before': {
          borderBottomColor: fieldEdge(theme),
        },
        '&:hover:not(.Mui-disabled):before': {
          borderBottomColor: roleMark(theme, theme.palette.primary),
        },
        '&:after': {
          borderBottomColor: roleMark(theme, theme.palette.primary),
        },
      };
    case 'gradient':
      return gradientStyles(theme);
    default:
      return {};
  }
};

/** The two ends of the gradient fill, each a tint a word can lie on. */
const gradientStops = ({ palette }: Theme, strength: number): [string, string] => [roleWash(palette.primary, strength), roleWash(palette.secondary, strength)];

/** The 135° fill between the two brand hues, at one of its three strengths. */
const gradientFill = (theme: Theme, strength: number): string => roleGradient(INPUT_GRADIENT.angleDeg, ...gradientStops(theme, strength));

// The border is a gradient painted behind the field and masked to a 2px ring,
// since CSS cannot put a gradient on `border-color` directly.
const gradientStyles = (theme: Theme): CSSObject => ({
  background: gradientFill(theme, INPUT_GRADIENT.fill.rest),
  border: `${rem(theme, INPUT_GRADIENT.borderWidth)} solid transparent`,
  backgroundOrigin: 'border-box',
  backgroundClip: 'padding-box, border-box',
  position: 'relative',
  '&::before': {
    content: '""',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 'inherit',
    background: roleGradient(INPUT_GRADIENT.angleDeg, theme.palette.primary.main, theme.palette.secondary.main),
    mask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
    maskComposite: 'exclude',
    padding: rem(theme, INPUT_GRADIENT.borderWidth),
    zIndex: -1,
  },
  '&:hover': {
    background: gradientFill(theme, INPUT_GRADIENT.fill.hover),
  },
  '&.Mui-focused': {
    background: gradientFill(theme, INPUT_GRADIENT.fill.focused),
    '&::before': {
      background: roleGradient(INPUT_GRADIENT.angleDeg, theme.palette.primary.dark, theme.palette.secondary.dark),
    },
  },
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

export const outlinedStyles = (theme: Theme): CSSObject => ({
  '& fieldset': {
    borderColor: fieldEdge(theme),
  },
  '&:hover fieldset': {
    borderColor: roleMark(theme, theme.palette.primary),
  },
  '&.Mui-focused fieldset': {
    borderColor: roleMark(theme, theme.palette.primary),
    borderWidth: rem(theme, INPUT_BORDER.focused),
  },
  '&.Mui-error fieldset': {
    borderColor: roleLine(theme, theme.palette.error),
  },
});

/** The label and the helper text of a field in error, as words: MUI writes both in the role's fill. A disabled field keeps MUI's. */
export const errorWordStyles = (theme: Theme, floating?: boolean): CSSObject => ({
  '& .MuiInputLabel-root.Mui-error:not(.Mui-disabled), & .MuiFormHelperText-root.Mui-error:not(.Mui-disabled)': {
    color: heldOnFill(theme, roleWord(theme.palette.error)),
  },
  ...(floating ? { '& .MuiInputLabel-shrink.Mui-error:not(.Mui-disabled)': { color: roleWord(theme.palette.error) } } : {}),
});

/** The see-through tint a variant paints under its words, at the strength of a focused field: the farthest it moves from what lies around. */
export const fieldWash = (theme: Theme, variant?: InputVariant): string | undefined => {
  switch (variant) {
    case 'filled':
      return glassOf({ color: theme.palette.action.hover, share: FILLED_WASH.focused });
    case 'glass':
      return glassOf({ color: theme.palette.background.paper, share: INPUT_GLASS.background.focused });
    case 'gradient':
      return roleWash(theme.palette.primary, INPUT_GRADIENT.fill.focused);
    default:
      return undefined;
  }
};

/** Every colour a focused field of `variant` paints under its label: {@link fieldWash}, and both ends of the gradient. */
export const fieldPaints = (theme: Theme, variant?: InputVariant): readonly string[] => {
  if (variant === 'gradient') return gradientStops(theme, INPUT_GRADIENT.fill.focused);
  const wash = fieldWash(theme, variant);
  return wash === undefined ? [] : [wash];
};

/**
 * The words of a field with no tone, held on the fill of a `Box` around: the value and what sits beside it (over the
 * field's own `wash`), the label at rest and the helper text. Anywhere else MUI's own inks are the theme's, so nothing is
 * written. A `floating` label brings a paper of its own when it lifts, and keeps MUI's ink there. A disabled field keeps
 * MUI's; the rules of error and warning win over these, and `FieldLabel` holds the focused label.
 */
const wordsOnFill = (theme: Theme, wash?: string, floating?: boolean): CSSObject => {
  const quiet = wordHere(theme, 'secondary');
  if (heldOnFill(theme, theme.palette.text.primary, wash) === theme.palette.text.primary && quiet === theme.palette.text.secondary) return {};
  return {
    '& .MuiInputBase-root:not(.Mui-disabled)': { color: wordHere(theme, 'primary', wash) },
    '& .MuiInputBase-root:not(.Mui-disabled) > .MuiInputAdornment-root > .MuiTypography-root': { color: wordHere(theme, 'secondary', wash) },
    '& .MuiInputLabel-root:not(.Mui-disabled):where(:not(.Mui-focused)), & .MuiFormHelperText-root:not(.Mui-disabled)': { color: quiet },
    ...(floating ? { '& .MuiInputLabel-shrink:not(.Mui-disabled):where(:not(.Mui-focused))': { color: theme.palette.text.secondary } } : {}),
  };
};

/** The placeholder is a word in the quiet ink: MUI fades the value's by an opacity that need not read. A disabled field keeps MUI's. */
export const placeholderStyles = (theme: Theme, wash?: string, floating?: boolean): CSSObject => ({
  ...wordsOnFill(theme, wash, floating),
  '& .MuiInputBase-input:not(.Mui-disabled)::placeholder': {
    color: wordHere(theme, 'secondary', wash),
    opacity: 1,
  },
});

/**
 * The warning tone, drawn where `error` draws (the outline, the label, the
 * helper text) and on the filled and standard underlines MUI paints for error.
 * Declared after `outlinedStyles` so it wins hover and focus, as `.Mui-error`
 * does. Never applied while `error` is set: error wins.
 */
export const warningStyles = (theme: Theme, floating?: boolean): CSSObject => {
  const { warning } = theme.palette;
  const line = roleLine(theme, warning);
  return {
    '& .MuiOutlinedInput-root fieldset, & .MuiOutlinedInput-root:hover fieldset, & .MuiOutlinedInput-root.Mui-focused fieldset': {
      borderColor: line,
    },
    '& .MuiFilledInput-root::before, & .MuiFilledInput-root::after, & .MuiInput-root::before, & .MuiInput-root::after': {
      borderBottomColor: line,
    },
    '& .MuiInputLabel-root, & .MuiInputLabel-root.Mui-focused, & .MuiFormHelperText-root, & .MuiInputLabel-root:not(.Mui-disabled), & .MuiFormHelperText-root:not(.Mui-disabled)': {
      color: heldOnFill(theme, roleWord(warning)),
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
  backgroundColor: glassOf({ color: theme.palette.action.hover, share: FILLED_WASH.rest }),
  '&:hover': {
    backgroundColor: glassOf({ color: theme.palette.action.hover, share: FILLED_WASH.hover }),
  },
  '&.Mui-focused': {
    backgroundColor: glassOf({ color: theme.palette.action.hover, share: FILLED_WASH.focused }),
  },
});
