import { ThemeContext } from '@emotion/react';
import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { pointedEdge, targetCardLayout } from './TargetCard.base';
import { TARGET_CARD_METRICS } from './TargetCard.metrics';
import type { TargetCardProps } from './TargetCard.types';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { useInside } from '../../../platform/on-page';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { sxRem } from '../../../tokens/relative';
import { Text } from '../../typography/Text';
import { layoutToSx, surfaceSx } from '../Box/Box';
import { borderColorOf, contentTheme, groundInside } from '../Box/box-colors';
import { resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import { inheritedInkSx } from '../Box/box-words';
import { ownWords } from '../../../platform/words-around';
import { markHere } from '../../../tokens/words-on-fill';

/** The button's own target, design px a side: the shared tap floor. */
const TARGET = TAP_FLOOR_PX;

/**
 * The card's states. `isolation` keeps the stretched target's layer inside the
 * card; the ring is the card's, drawn while its button holds the keyboard.
 */
const STATES: SxProps<Theme> = {
  position: 'relative',
  isolation: 'isolate',
  cursor: 'pointer',
  '&:has(:focus-visible)': {
    outline: (theme: Theme) => `${sxRem(2)(theme)} solid ${markHere(theme, theme.palette.primary)}`,
    outlineOffset: sxRem(2),
  },
};

/** The default corner: a number here is a multiple of `shape.borderRadius`. */
const CORNER_SX = { borderRadius: TARGET_CARD_METRICS.radiusFactor };

/**
 * The heading's button. Its `::after` covers the card (over whatever follows,
 * so no content takes the click), and its own box is at least 40px a side with
 * the line's height kept: it pads one line up to 40px and the margins give that
 * padding back, so a heading that wraps keeps its own height and pulls nothing.
 */
const buttonSx = (radius: number | string | undefined): SxProps<Theme> => ({
  all: 'unset',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  boxSizing: 'border-box',
  minHeight: sxRem(TARGET),
  minWidth: sxRem(TARGET),
  paddingBlock: (theme: Theme) => `max(0px, calc((${sxRem(TARGET)(theme)} - 1lh) / 2))`,
  marginBlock: (theme: Theme) => `min(0px, calc((1lh - ${sxRem(TARGET)(theme)}) / 2))`,
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    zIndex: 1,
    borderRadius: radius,
  },
});

/**
 * A card whose heading holds the one button and whose whole surface is that
 * button's target: one tab stop, the heading kept in the outline, the border
 * primary under the pointer. `ref` reaches the button.
 */
export const TargetCard = React.forwardRef<HTMLButtonElement, TargetCardProps>((props, ref) => {
  const { heading, headingLevel = 'h2', onClick, icon, children, as = 'div', ...boxProps } = props;
  const uiTheme = useUiTheme();
  const muiTheme = useTheme();
  const { layout } = splitBoxProps(boxProps);
  const own = targetCardLayout(layout);
  const resolved = resolveBoxLayout(own, uiTheme, muiTheme);
  // Already CSS (the corner in px), so the button's cover can take the card's own.
  const cardSx = layoutToSx(resolved, muiTheme);
  // The words stand on the card's own ground, as in a `Box` of the same `bg`.
  const contents = contentTheme(muiTheme, own, resolved.backgroundColor);
  const pointed = pointedEdge(borderColorOf(uiTheme, 'primary', { inside: groundInside(uiTheme, own), around: muiTheme }), contents);
  const inside = useInside(contents, muiTheme);
  return ownWords(
    <MuiBox
      component={as}
      data-testid={resolveTestId(layout)}
      sx={[CORNER_SX, cardSx, ...inheritedInkSx(muiTheme, contents), ...surfaceSx(own, muiTheme), STATES, { '&:hover': { borderColor: pointed } }] as SxProps<Theme>}
    >
      <ThemeContext.Provider value={inside}>
        {icon ? (
          <MuiBox aria-hidden sx={{ display: 'flex', flexDirection: 'column' }}>
            {icon}
          </MuiBox>
        ) : null}
        <Text variant="body" size="lg" weight="semibold" as={headingLevel} wrapAnywhere>
          <MuiBox
            component="button"
            type="button"
            ref={ref}
            onClick={onClick}
            data-testid={childTestId(layout, 'open', 'target-card')}
            sx={buttonSx(cardSx.borderRadius ?? CORNER_SX.borderRadius)}
          >
            {heading}
          </MuiBox>
        </Text>
        {children}
      </ThemeContext.Provider>
    </MuiBox>
  );
});

TargetCard.displayName = 'TargetCard';
