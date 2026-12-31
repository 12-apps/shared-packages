import FormControl, { type FormControlProps } from '@mui/material/FormControl/index.js';
import { type CSSObject, keyframes, styled, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  SELECT_GLASS,
  SELECT_GLOW,
  SELECT_PULSE,
  selectInputSize,
} from './Select.metrics';
import type { SelectProps } from './Select.types';
import { LabelledFieldContext } from '../FieldLabel';

import { fieldEdge } from '../../../tokens/field-edge';
import { FIELD_BORDER_WIDTH, fieldControlStyles, fieldHeight } from '../../../tokens/field-height';
import type { SizeValue } from '../../../tokens/vocabulary';
import { fieldRadius } from '../../../tokens/field-radius';
import { rem } from '../../../tokens/relative';
import { edgeOnPaint, fillOf, iconOnPaint, type Paints } from '../../../tokens/painted-ground';
import { roleHalo, roleTyped } from '../../../tokens/role-paint';
import { disabledGround } from '../Input/Input.metrics';
import { activeEdge, disabledTint, disabledWordStyles, errorWordStyles, fieldPaints, fieldTints, gradientStyles, outlinedStyles, outlineOnFill, placeholderStyles } from '../Input/Input.styles';
import { gradientOnPaper } from '../Input/gradient-fill';
import { gradientLabelStyles, ON_PAPER } from '../Input/gradient-on-paper';

/**
 * THE FIELD CHROME BOTH WEB SELECTS WEAR — the menu `Select` and the searchable
 * one it becomes past {@link SEARCHABLE_MIN_OPTIONS} options. Shared so the two
 * cannot drift: a form whose short select and long select were drawn by two
 * copies of these rules would show it the first time one of them changed.
 */

// Define pulse animation
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, SELECT_PULSE.spread)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

/** Glow ring on the outlined input, keyed off the `glow` prop. */
const glowStyles = (theme: Theme): CSSObject => ({
  '& .MuiOutlinedInput-root': {
    boxShadow: `0 0 ${rem(theme, SELECT_GLOW.rest.blur)} ${roleHalo(theme.palette.primary, SELECT_GLOW.rest.alpha)}`,
    '&.Mui-focused': {
      boxShadow: `0 0 ${rem(theme, SELECT_GLOW.focused.blur)} ${roleHalo(theme.palette.primary, SELECT_GLOW.focused.alpha)}`,
    },
  },
});

/** Pulsing halo behind the control, keyed off the `pulse` prop. */
const pulseStyles = (theme: Theme, size: SizeValue): CSSObject => ({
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
    opacity: SELECT_PULSE.opacity,
    animation: `${pulseAnimation(theme)} ${SELECT_PULSE.ms / 1000}s infinite`,
    pointerEvents: 'none',
    zIndex: -1,
  },
});

/** `glass` variant: translucent, blurred background. */
const glassVariant = (theme: Theme): CSSObject => ({
  backgroundColor: fieldTints(theme, 'glass', 'rest')[0],
  backdropFilter: `blur(${rem(theme, SELECT_GLASS.blur)})`,
  // The field hairline.
  border: `${FIELD_BORDER_WIDTH}px solid ${edgeOnPaint(theme, fieldEdge(theme), [fieldTints(theme, 'glass', 'rest')])}`,
  '& fieldset': { border: 'none' },
  '&:hover': {
    backgroundColor: fieldTints(theme, 'glass', 'hover')[0],
    borderColor: edgeOnPaint(theme, roleHalo(theme.palette.primary, SELECT_GLASS.hoverBorderAlpha), [fieldTints(theme, 'glass', 'hover')], roleTyped(theme.palette.primary, SELECT_GLASS.hoverBorderAlpha)),
  },
  '&.Mui-focused': {
    backgroundColor: fieldTints(theme, 'glass', 'focused')[0],
    borderColor: activeEdge(theme, [fieldTints(theme, 'glass', 'focused')]),
    boxShadow: `0 0 0 ${rem(theme, SELECT_GLASS.focusRing.width)} ${roleHalo(theme.palette.primary, SELECT_GLASS.focusRing.alpha)}`,
  },
  ...disabledTint(theme, 'glass'),
});

/** The outline of the gradient `Input`, for a paper, which hides the ring. A disabled field keeps none. */
const outlineOnPaper = (theme: Theme): CSSObject => ({
  ...gradientOnPaper(theme),
  ...outlinedStyles(theme, 'gradient'),
  '&:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': { borderStyle: 'solid' },
});

/** `gradient` variant: the fill and the ring of the gradient `Input`, and its outline where nothing shows the ring: inside a filled `Box` and on a paper. */
const gradientVariant = (theme: Theme): CSSObject => ({
  ...gradientStyles(theme),
  ...(fillOf(theme) ? outlineOnFill(theme, 'gradient') : { '& fieldset': { borderStyle: 'none' }, [ON_PAPER]: outlineOnPaper(theme) }),
});

/** Pick the variant style block for the outlined input. */
const variantStyles = (theme: Theme, variant: SelectProps['variant']): CSSObject => {
  if (variant === 'glass') return glassVariant(theme);
  if (variant === 'gradient') return gradientVariant(theme);
  return outlinedStyles(theme);
};

/** What the field paints under its words; the `default` one paints nothing. */
const paintsOf = (theme: Theme, variant: SelectProps['variant']): Paints => (variant === 'default' ? [] : fieldPaints(theme, variant));

/** The arrow, on what the field paints inside a filled `Box`. Anywhere else, and disabled, it keeps MUI's ink. */
const arrowStyles = (theme: Theme, paints: Paints): CSSObject => {
  const { active } = theme.palette.action;
  const color = iconOnPaint(theme, active, paints);
  return color === active ? {} : { '& .MuiSelect-icon:not(.Mui-disabled), & .MuiAutocomplete-popupIndicator:not(.Mui-disabled)': { color } };
};

const StyledFormControl = styled(FormControl, {
  shouldForwardProp: (prop) =>
    prop !== 'customVariant' && prop !== 'fieldSize' && prop !== 'glow' && prop !== 'pulse',
})<{
  customVariant?: SelectProps['variant'];
  fieldSize: SizeValue;
  glow?: boolean;
  pulse?: boolean;
}>(({ theme, customVariant, fieldSize, glow, pulse }) => ({
  position: 'relative',
  // The theme's field height for this size — the height `Input` draws for it.
  ...fieldControlStyles(theme, fieldSize),
  ...placeholderStyles(theme, paintsOf(theme, customVariant)),
  ...errorWordStyles(theme, paintsOf(theme, customVariant)),
  ...(customVariant === 'gradient' ? gradientLabelStyles(theme, paintsOf(theme, customVariant)) : {}),
  ...arrowStyles(theme, paintsOf(theme, customVariant)),
  ...disabledWordStyles(theme, disabledGround(theme, customVariant === 'default' ? undefined : customVariant)),
  ...(glow ? glowStyles(theme) : {}),
  ...(pulse ? pulseStyles(theme, fieldSize) : {}),
  '& .MuiOutlinedInput-root': {
    transition: 'all 0.3s ease',
    borderRadius: fieldRadius(theme),
    ...variantStyles(theme, customVariant),
  },
}));

/** What {@link SelectFieldControl} takes: a FormControl, plus the four look switches. */
export interface SelectFieldControlProps extends FormControlProps {
  customVariant?: SelectProps['variant'];
  fieldSize: SizeValue;
  glow?: boolean;
  pulse?: boolean;
  'data-testid'?: string;
}

/**
 * The styled FormControl, behind a component with a NAMED type: a `styled()`
 * export's inferred type reaches into `@mui/system`'s pnpm path, which the
 * declaration build refuses to write (TS2742).
 */
export const SelectFieldControl = React.forwardRef<HTMLDivElement, SelectFieldControlProps>(
  (props, ref) => (
    <LabelledFieldContext.Provider value={{ variant: props.customVariant }}>
      <StyledFormControl ref={ref} {...props} />
    </LabelledFieldContext.Provider>
  ),
);

SelectFieldControl.displayName = 'SelectFieldControl';

/**
 * The house scale as a FormControl size.
 *
 * Not `muiSize`: that collapses five onto MUI's three, and a FormControl takes
 * only two. This component's scale is already narrowed to `sm | md`, so the map
 * is exact rather than lossy.
 */
export const formControlSize = (size: SelectProps['size']): 'small' | 'medium' | undefined => {
  if (size === undefined) return undefined;
  return selectInputSize(size) === 'sm' ? 'small' : 'medium';
};

/** `wrapOptions`: an option's words over as many lines as they need, a word longer than a line included. */
export const WRAPPED_OPTION = { whiteSpace: 'normal', overflowWrap: 'anywhere' } as const;
