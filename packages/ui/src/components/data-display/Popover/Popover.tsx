import type { PaperProps } from '@mui/material/Paper/index.js';
import Paper from '@mui/material/Paper/index.js';
import MuiPopover from '@mui/material/Popover/index.js';
import { alpha, keyframes, styled, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { POPOVER_ELEVATION, POPOVER_TEST_ID } from './Popover.metrics';
import { PopoverNotice } from './Popover.notice';
import { modalPaperSx, noticePaperSx } from './Popover.paper';
import { asksForAPlace, PlacedPopover } from './Popover.placed';
import type { PopoverProps } from './Popover.types';
import { onPage } from '../../../platform/on-page';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { PLAIN_PAPER, POPUP_ELEVATION, raisedEdge } from '../../../utils/raised-paper';

/** The popover draws its own border: only the colour is named, for what it holds. */
const namedEdge = (theme: Theme) => raisedEdge(theme, POPUP_ELEVATION, { drawn: false });

// Define pulse animation
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, 10)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

const StyledPaper = styled(Paper, {
  shouldForwardProp: (prop) => 
    !['customVariant', 'glow', 'pulse'].includes(prop as string),
})<{ 
  customVariant?: string; 
  glow?: boolean; 
  pulse?: boolean; 
}>(({ theme, customVariant, glow, pulse }) => ({
  borderRadius: theme.spacing(1.5),
  transition: 'all 0.3s ease',
  position: 'relative',
  overflow: 'hidden',

  // Variant styles
  ...(customVariant === 'default' && {
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    boxShadow: theme.shadows[8],
  }),

  ...(customVariant === 'glass' && {
    backgroundColor: alpha(theme.palette.background.paper, 0.1),
    backdropFilter: `blur(${rem(theme, 20)})`,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    boxShadow: `${rems(theme, 0, 8, 32)} ${shadowInk(theme, 0.1)}`,
  }),

  ...(customVariant === 'arrow' && {
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    boxShadow: theme.shadows[12],
  }),

  // Glow effect
  ...(glow && !pulse && {
    boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(theme.palette.primary.main, 0.3)} !important`,
    filter: 'brightness(1.05)',
  }),

  // Pulse animation
  ...(pulse && !glow && {
    position: 'relative',
    '&::after': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: 'inherit',
      backgroundColor: theme.palette.primary.main,
      opacity: 0.1,
      animation: `${pulseAnimation(theme)} 2s infinite`,
      pointerEvents: 'none',
      zIndex: -1,
    },
  }),

  // Both glow and pulse
  ...(glow && pulse && {
    position: 'relative',
    boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(theme.palette.primary.main, 0.3)} !important`,
    filter: 'brightness(1.05)',
    '&::after': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: 'inherit',
      backgroundColor: theme.palette.primary.main,
      opacity: 0.1,
      animation: `${pulseAnimation(theme)} 2s infinite`,
      pointerEvents: 'none',
      zIndex: -1,
    },
  }),
}));

const sxList = (sx: PaperProps['sx']) => (Array.isArray(sx) ? sx : [sx ?? {}]);

export const Popover = React.forwardRef<HTMLDivElement, PopoverProps>(
  ({
    variant = 'default',
    glow = false,
    pulse = false,
    maxWidth,
    paperStyle,
    nonModal = false,
    dataTestId,
    children,
    PaperProps: callerPaper,
    edgeGap,
    flip,
    fit,
    anchorX,
    ...props
  }, ref) => {
    const place = { edge: edgeGap, flip, fit, anchorX };
    const look = { variant, cap: maxWidth, paperStyle };
    // After the caller's props, and merged rather than replaced: a caller's
    // `PaperProps` used to land last and drop the styled paper, its variant
    // and the width cap; and its `sx` now adds to the cap instead.
    const paperWith = (said: SxProps<Theme>[]) => ({
      ...callerPaper,
      component: StyledPaper as React.ComponentType<PaperProps>,
      customVariant: variant,
      glow,
      pulse,
      sx: [PLAIN_PAPER, namedEdge, ...said, ...sxList(callerPaper?.sx)],
    }) as PaperProps & { customVariant?: string; glow?: boolean; pulse?: boolean };
    const testId = dataTestId || POPOVER_TEST_ID;

    if (nonModal) {
      return onPage(
        <PopoverNotice ref={ref} testId={testId} paperStyle={paperStyle} {...props}>
          <Paper elevation={POPOVER_ELEVATION} {...paperWith(noticePaperSx(look))}>
            {children}
          </Paper>
        </PopoverNotice>,
      );
    }
    if (asksForAPlace(place) && props.anchorReference !== 'none') {
      return onPage(
        <PlacedPopover ref={ref} testId={testId} {...props} place={place} look={look} paperWith={paperWith}>
          {children}
        </PlacedPopover>,
      );
    }
    return onPage(
      <MuiPopover ref={ref} data-testid={testId} {...props} PaperProps={paperWith(modalPaperSx(look))}>
        {children}
      </MuiPopover>,
    );
  },
);

Popover.displayName = 'Popover';
