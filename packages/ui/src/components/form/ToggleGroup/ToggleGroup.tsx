import Box from '@mui/material/Box/index.js';
import ToggleButton from '@mui/material/ToggleButton/index.js';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup/index.js';
import { alpha, useTheme, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { quietSelectedSx, selectedSx, type ChosenPalette } from './ToggleGroup.chosen';
import { FRAMED_CONTENT_SX, FRAMED_LABEL_SX, framedDisabledSx, framedPartSx, framedRestSx } from './ToggleGroup.framed';
import { framedVariants } from './ToggleGroup.framed-variants';
import { useKeepFocus } from './ToggleGroup.keep-focus';
import { groupedSizing, SIZE_MAP, type GroupedSizing } from './ToggleGroup.metrics';
import { splitLook } from './ToggleGroup.segmented';
import type { ToggleGroupProps } from './ToggleGroup.types';
import { asFieldSize, FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { fieldRadius } from '../../../tokens/field-radius';
import { controlNeutral } from '../../../tokens/ink';
import { rem, remPx } from '../../../tokens/relative';
import { cssLengthToPx } from '../../../tokens/css-units';

/** The glass frame's padding (4px at the design scale); its border is the field hairline. */
const glassPadding = (theme: Theme): string => rem(theme, 4);

const getColorFromTheme = (theme: Theme, color: string) => {
  if (color === 'neutral') {
    const neutral = controlNeutral(theme);
    return { ...neutral, hover: neutral.dark, contrastText: theme.palette.getContrastText(neutral.main) };
  }

  const role = theme.palette[color === 'danger' ? 'error' : (color as 'primary')] ?? theme.palette.primary;
  return { ...role, hover: role.hover ?? role.dark };
};

/** The glass frame's radius: the field radius plus its padding, the buttons' margin and its border. */
const glassFrameRadius = (theme: Theme): number =>
  fieldRadius(theme) + remPx(theme, 4) + cssLengthToPx(theme.spacing(0.5), 4) + FIELD_BORDER_WIDTH;

const StyledToggleGroup = styled(ToggleButtonGroup, {
  shouldForwardProp: (prop) => prop !== 'glass',
})<{ glass?: boolean }>(({ theme, glass }) => {
  // Each button is the field, so it takes the field radius. The glass frame
  // around them is inset by its padding, the buttons' margin and its border,
  // and rounds by that much more so the two corners stay concentric.
  const radius = fieldRadius(theme);
  return {
    ...(glass
      ? {
          backgroundColor: alpha(theme.palette.background.paper, 0.1),
          backdropFilter: `blur(${rem(theme, 20)})`,
          borderRadius: glassFrameRadius(theme),
          padding: glassPadding(theme),
          border: `${FIELD_BORDER_WIDTH}px solid ${alpha(theme.palette.divider, 0.2)}`,
        }
      : { backgroundColor: 'transparent', backdropFilter: 'none', borderRadius: radius, padding: 0, border: 'none' }),

    '& .MuiToggleButtonGroup-grouped': {
      margin: theme.spacing(0.5),
      border: 0,
      borderRadius: `${radius}px !important`,
    },
  };
});

/**
 * A part's size: the size's side padding and type, the theme's field height, and
 * 500, with the caller's grouped sizing over them (`segmented`/`fit` outrank it).
 */
function partSizeSx(theme: Theme, size: string, sizing: GroupedSizing): { sidePadding: string; part: Record<string, unknown> } {
  const { side, fontSize } = SIZE_MAP[size as keyof typeof SIZE_MAP] ?? SIZE_MAP.md;
  const sidePadding = sizing.px === undefined ? rem(theme, side) : theme.spacing(sizing.px);
  return {
    sidePadding,
    part: {
      fontWeight: sizing.fontWeight,
      padding: `0 ${sidePadding}`,
      fontSize: rem(theme, sizing.fontSize ?? fontSize),
      // The theme's field height for the size, or the caller's; the label centres in it.
      minHeight: sizing.minHeight === undefined ? fieldHeight(theme, asFieldSize(size)) : rem(theme, sizing.minHeight),
    },
  };
}

/** The chosen option's rules under each `selection`; a tint is the grouped look's, another draws it filled. */
function chosenPartSx(theme: Theme, palette: ChosenPalette, props: Pick<ToggleGroupProps, 'selection' | 'gradient' | 'look'>) {
  const { selection, gradient = false, look = 'grouped' } = props;
  if (selection === 'quiet') return quietSelectedSx(theme, look === 'framed');
  if (typeof selection === 'function' && look === 'grouped') return selection(theme, palette);
  return selectedSx(theme, palette, gradient, look === 'framed');
}

export const ToggleGroup = forwardRef<HTMLDivElement, ToggleGroupProps>(
  (
    {
      variant = 'single',
      color = 'primary',
      size = 'md',
      options,
      glass = false,
      gradient,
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
    const framed = props.look === 'framed';
    const { sidePadding, part } = partSizeSx(theme, size, sizing);
    const variants = framedVariants(theme, { ...props, selection });

    return (
      <StyledToggleGroup
        ref={keep.ref}
        glass={glass && !framed}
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
              ...part,
              ...(framed ? { ...framedPartSx(sidePadding, theme.spacing(0.5)), ...framedRestSx(theme), ...variants.rest } : {}),

              ...chosenPartSx(theme, colorPalette, { ...props, selection, gradient }),
              ...(framed ? { ...variants.chosen, ...framedDisabledSx(theme) } : {}),
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ...(framed ? { ...FRAMED_CONTENT_SX, ...variants.content } : {}) }}>
              {option.icon}
              {framed ? (
                <Box component="span" sx={{ ...FRAMED_LABEL_SX, ...variants.label }}>
                  {option.label}
                </Box>
              ) : (
                option.label
              )}
            </Box>
          </ToggleButton>
        ))}
      </StyledToggleGroup>
    );
  },
);

ToggleGroup.displayName = 'ToggleGroup';
