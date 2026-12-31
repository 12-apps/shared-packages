import Box from '@mui/material/Box/index.js';
import ToggleButton from '@mui/material/ToggleButton/index.js';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup/index.js';
import { useTheme, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React, { forwardRef } from 'react';

import { paintSx, selectedSx } from './ToggleGroup.chosen';
import { coloursOf } from './ToggleGroup.colours';
import { FRAMED_CONTENT_SX, FRAMED_LABEL_SX, framedDisabledSx, framedPartSx, framedRestSx } from './ToggleGroup.framed';
import { framedVariants } from './ToggleGroup.framed-variants';
import { useKeepFocus } from './ToggleGroup.keep-focus';
import { groupedSizing, SIZE_MAP, type GroupedSizing } from './ToggleGroup.metrics';
import { splitLook } from './ToggleGroup.segmented';
import type { ToggleGroupProps } from './ToggleGroup.types';
import { asFieldSize, FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { fieldRadius } from '../../../tokens/field-radius';
import { controlRole } from '../../../tokens/control-role';
import { rem, remPx } from '../../../tokens/relative';
import { cssLengthToPx } from '../../../tokens/css-units';
import { type GroupColours, standsOf } from '../../../tokens/toggle-group-paint';
import { OnPage } from '../../../platform/on-page';
import { PRESS_RING_WIDTH, pressMark } from '../Button/Button.metrics';

/** The glass frame's padding (4px at the design scale); its border is the field hairline. */
const glassPadding = (theme: Theme): string => rem(theme, 4);

/** The glass frame's radius: the field radius plus its padding, the buttons' margin and its border. */
const glassFrameRadius = (theme: Theme): number =>
  fieldRadius(theme) + remPx(theme, 4) + cssLengthToPx(theme.spacing(0.5), 4) + FIELD_BORDER_WIDTH;

const StyledToggleGroup = styled(ToggleButtonGroup, {
  shouldForwardProp: (prop) => prop !== 'pane',
})<{ pane?: GroupColours }>(({ theme, pane }) => {
  // Each button is the field, so it takes the field radius. The glass frame
  // around them is inset by its padding, the buttons' margin and its border,
  // and rounds by that much more so the two corners stay concentric.
  const radius = fieldRadius(theme);
  return {
    ...(pane
      ? {
          backgroundColor: pane.pane,
          backdropFilter: `blur(${rem(theme, 20)})`,
          borderRadius: glassFrameRadius(theme),
          padding: glassPadding(theme),
          border: `${FIELD_BORDER_WIDTH}px solid ${pane.paneEdge}`,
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

/**
 * What a part paints in every state. MUI marks a press and the keyboard's focus with a ripple in the label's own ink,
 * which takes the ground towards the word: a press is a ring inside the edge in that ink, and the focus is an outline.
 */
function partPaintSx(theme: Theme, colours: GroupColours, { selection, look = 'grouped' }: Pick<ToggleGroupProps, 'selection' | 'look'>) {
  const { rest, hover, off, chosenOff } = colours;
  const press = { '&&:active': { boxShadow: pressMark(false, rem(theme, PRESS_RING_WIDTH), 'currentColor') } };
  if (look === 'framed') return { ...framedRestSx(colours), ...selectedSx(theme, colours, selection === 'quiet'), ...framedDisabledSx(colours), ...press };
  return {
    color: rest.ink,
    '&:hover': { backgroundColor: hover.ground, color: hover.ink },
    ...selectedSx(theme, colours, selection === 'quiet'),
    '&.Mui-disabled': { color: off.ink },
    '&.Mui-selected.Mui-disabled': paintSx(chosenOff),
    ...press,
  };
}

/** What a tint draws over the parts: the grouped look's alone. */
function tintSx(theme: Theme, { color, look = 'grouped', selection }: Pick<ToggleGroupProps, 'color' | 'look' | 'selection'>): object {
  return typeof selection === 'function' && look === 'grouped' ? selection(theme, controlRole(theme, color).role) : {};
}

const FramedLabel = ({ sx, children }: { sx: object; children: React.ReactNode }): React.JSX.Element => (
  <Box component="span" sx={{ ...FRAMED_LABEL_SX, ...sx }}>
    {children}
  </Box>
);

const isChosen = (value: ToggleGroupProps['value'], option: string): boolean => (Array.isArray(value) ? value.includes(option) : value === option);

export const ToggleGroup = forwardRef<HTMLDivElement, ToggleGroupProps>(
  (
    {
      variant = 'single',
      color,
      size = 'md',
      options,
      glass,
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
    const colours = coloursOf(theme, { ...props, color, glass, gradient, selection });
    const keep = useKeepFocus(ref, { options, value, dataTestId, disabled: props.disabled === true });
    const sizing = groupedSizing(props);
    const { group, rest } = splitLook(theme, colours, keep.picking(onChange), props);
    const framed = props.look === 'framed';
    const { sidePadding, part } = partSizeSx(theme, size, sizing);
    const tint = tintSx(theme, { color, look: props.look, selection });
    const variants = framedVariants(theme, props);

    return (
      <StyledToggleGroup
        ref={keep.ref}
        pane={glass && !framed ? colours : undefined}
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
            disableRipple
            aria-label={option.ariaLabel}
            data-testid={`${dataTestId}-item-${option.value}`}
            sx={{
              textTransform: 'none',
              transition: 'all 0.3s ease',
              ...part,
              ...(framed ? framedPartSx(sidePadding, theme.spacing(0.5)) : {}),
              ...partPaintSx(theme, colours, { look: props.look, selection }),
              ...tint,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ...(framed ? { ...FRAMED_CONTENT_SX, ...variants.content } : {}) }}>
              <OnPage own={standsOf(colours, isChosen(value, option.value), props.disabled === true || option.disabled === true)}>
                {option.icon}
                {framed ? <FramedLabel sx={variants.label}>{option.label}</FramedLabel> : option.label}
              </OnPage>
            </Box>
          </ToggleButton>
        ))}
      </StyledToggleGroup>
    );
  },
);

ToggleGroup.displayName = 'ToggleGroup';
