import Box from '@mui/material/Box/index.js';
import ToggleButton from '@mui/material/ToggleButton/index.js';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup/index.js';
import { alpha, useTheme, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { useKeepFocus } from './ToggleGroup.keep-focus';
import { groupedSizing, type GroupedSizing } from './ToggleGroup.metrics';
import { splitLook } from './ToggleGroup.segmented';
import type { ToggleGroupProps } from './ToggleGroup.types';
import { themeHoverFill } from '../../../tokens/contrast';
import { asFieldSize, FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { fieldRadius } from '../../../tokens/field-radius';
import { controlNeutral } from '../../../tokens/ink';
import { rem, remPx, rems } from '../../../tokens/relative';
import { cssLengthToPx } from '../../../tokens/css-units';

/** The glass frame's padding (4px at the design scale); its border is the field hairline. */
const glassPadding = (theme: Theme): string => rem(theme, 4);

const getColorFromTheme = (theme: Theme, color: string) => {
  if (color === 'neutral') {
    const neutral = controlNeutral(theme);
    const contrastText = theme.palette.getContrastText(neutral.main);
    return { ...neutral, contrastText, hover: themeHoverFill(theme, { ...neutral, contrastText }) };
  }

  const colorMap = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  const palette = colorMap[color as keyof typeof colorMap] || theme.palette.primary;

  // Ensure palette has required properties
  const role = {
    main: palette.main,
    dark: palette.dark || palette.main,
    light: palette.light || palette.main,
    contrastText: palette.contrastText || theme.palette.getContrastText(palette.main),
  };
  return { ...role, hover: themeHoverFill(theme, { ...role, hover: palette.hover }) };
};

/** The glass frame's radius: the field radius plus its padding, the buttons' margin and its border. */
const glassFrameRadius = (theme: Theme): number =>
  fieldRadius(theme) + remPx(theme, 4) + cssLengthToPx(theme.spacing(0.5), 4) + FIELD_BORDER_WIDTH;

const StyledToggleGroup = styled(ToggleButtonGroup, {
  shouldForwardProp: (prop) => !['customColor', 'customSize', 'glass'].includes(prop as string),
})<{
  customColor?: string;
  customSize?: string;
  glass?: boolean;
}>(({ theme, glass }) => {
  // Each button is the field, so it takes the field radius. The glass frame
  // around them is inset by its padding, the buttons' margin and its border,
  // and rounds by that much more so the two corners stay concentric.
  const radius = fieldRadius(theme);
  return {
    backgroundColor: glass ? alpha(theme.palette.background.paper, 0.1) : 'transparent',
    backdropFilter: glass ? `blur(${rem(theme, 20)})` : 'none',
    borderRadius: glass ? glassFrameRadius(theme) : radius,
    padding: glass ? glassPadding(theme) : 0,
    border: glass ? `${FIELD_BORDER_WIDTH}px solid ${alpha(theme.palette.divider, 0.2)}` : 'none',

    '& .MuiToggleButtonGroup-grouped': {
      margin: theme.spacing(0.5),
      border: 0,
      borderRadius: `${radius}px !important`,
    },
  };
});

type Palette = ReturnType<typeof getColorFromTheme>;

/**
 * The chosen option's fill, in every state. MUI's own `.Mui-selected:hover` (and
 * its focus-visible) out-rank a plain `.Mui-selected` rule and paint the chosen
 * option a translucent grey under white text: hovered — as it always is right
 * after a click — or focused, it stopped reading as chosen (FUT-3831). It keeps
 * its colour's fill, its `hover` step on hover, and keyboard focus adds a ring,
 * never a new fill.
 */
function selectedSx(theme: Theme, palette: Palette, gradient: boolean) {
  const ring = rem(theme, FIELD_BORDER_WIDTH * 2);
  return {
    '&.Mui-selected': {
      backgroundColor: palette.main,
      color: palette.contrastText,
      ...(gradient && { background: `linear-gradient(135deg, ${palette.main}, ${palette.hover})` }),
    },
    '&.Mui-selected:hover': {
      backgroundColor: palette.hover,
      color: palette.contrastText,
      ...(gradient && { background: `linear-gradient(135deg, ${palette.hover}, ${palette.hover})` }),
    },
    '&.Mui-selected.Mui-focusVisible': { backgroundColor: palette.main, color: palette.contrastText },
    '&.Mui-focusVisible': { outline: `${ring} solid ${palette.main}`, outlineOffset: ring },
  };
}

/**
 * The chosen option drawn NEUTRAL (`selection="quiet"`, FUT-4063): the text ink
 * on a faint wash of it, ringed by a hairline in the secondary ink (an inset
 * shadow, so the option does not grow when chosen). The ring and the ink carry
 * the choice, never a brand colour.
 */
function quietSelectedSx(theme: Theme) {
  const ring = rem(theme, FIELD_BORDER_WIDTH * 2);
  const hairline = `inset 0 0 0 ${rem(theme, FIELD_BORDER_WIDTH)} ${theme.palette.text.secondary}`;
  const chosen = {
    backgroundColor: alpha(theme.palette.text.primary, 0.08),
    color: theme.palette.text.primary,
    boxShadow: hairline,
  };
  return {
    '&.Mui-selected': chosen,
    '&.Mui-selected:hover': { ...chosen, backgroundColor: alpha(theme.palette.text.primary, 0.12) },
    '&.Mui-selected.Mui-focusVisible': chosen,
    '&.Mui-focusVisible': { outline: `${ring} solid ${theme.palette.text.primary}`, outlineOffset: ring },
  };
}

/**
 * A part's size: the size's padding and type, the theme's field height, and
 * 500, with the caller's grouped sizing over them (`segmented`/`fit` outrank it).
 */
function partSizeSx(theme: Theme, size: string, sizing: GroupedSizing): Record<string, unknown> {
  const sizeMap = {
    xs: { padding: rems(theme, 4, 8), fontSize: rem(theme, 12) },
    sm: { padding: rems(theme, 6, 12), fontSize: rem(theme, 14) },
    md: { padding: rems(theme, 8, 16), fontSize: rem(theme, 16) },
    lg: { padding: rems(theme, 10, 20), fontSize: rem(theme, 18) },
    xl: { padding: rems(theme, 12, 24), fontSize: rem(theme, 20) },
  };
  return {
    fontWeight: sizing.fontWeight,
    ...sizeMap[size as keyof typeof sizeMap],
    ...(sizing.px === undefined ? {} : { paddingLeft: theme.spacing(sizing.px), paddingRight: theme.spacing(sizing.px) }),
    ...(sizing.fontSize === undefined ? {} : { fontSize: rem(theme, sizing.fontSize) }),
    // The theme's field height for the size, or the caller's; the label centres in it.
    minHeight: sizing.minHeight === undefined ? fieldHeight(theme, asFieldSize(size)) : rem(theme, sizing.minHeight),
  };
}

export const ToggleGroup = forwardRef<HTMLDivElement, ToggleGroupProps>(
  (
    {
      variant = 'single',
      color = 'primary',
      size = 'md',
      options,
      glass = false,
      gradient = false,
      value,
      onChange,
      dataTestId = 'toggle-group',
      selection = 'fill',
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    const colorPalette = getColorFromTheme(theme, color);
    const keep = useKeepFocus(ref, { options, value, dataTestId, disabled: props.disabled === true });
    const sizing = groupedSizing(props);
    const { group, rest } = splitLook(theme, colorPalette, keep.picking(onChange), props);


    return (
      <StyledToggleGroup
        ref={keep.ref}
        customColor={color}
        customSize={size}
        glass={glass}
        value={value}
        exclusive={variant === 'exclusive' || variant === 'single'}
        data-testid={dataTestId}
        data-selection={selection === 'quiet' ? 'quiet' : undefined}
        {...rest}
        {...group}
      >
        {options.map((option) => (
          <ToggleButton
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={option.ariaLabel}
            data-testid={`${dataTestId}-item-${option.value}`}
            sx={{
              textTransform: 'none',
              transition: 'all 0.3s ease',
              ...partSizeSx(theme, size, sizing),
              paddingTop: 0,
              paddingBottom: 0,

              ...(selection === 'quiet' ? quietSelectedSx(theme) : selectedSx(theme, colorPalette, gradient)),
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {option.icon}
              {option.label}
            </Box>
          </ToggleButton>
        ))}
      </StyledToggleGroup>
    );
  },
);

ToggleGroup.displayName = 'ToggleGroup';
