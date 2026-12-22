import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { oppositeAbsolute } from './Button.ripple';

/**
 * A Button with no fill, on a ground that is not the page's, writes in the ground's own ink.
 *
 * Its ink, brand or stated, is held for the page: on a bar of its own colour it read 1.00, and on a
 * bubble of the other mode a theme that declares 7 moved it toward the bubble. Hovered or pressed it
 * is filled with `hover`, which holds the ink. `within` names the ground: a paper inside it is a page
 * of its own, and its Buttons keep theirs. A disabled one keeps its grey.
 */
export const quietButtonsOn = (theme: Theme, within: string, ink: string, hover: string): CSSObject => ({
  [`& .MuiButton-root[data-page-ink]:not(.Mui-disabled):not([aria-disabled="true"]):not(${within} .MuiPaper-root *)`]: {
    color: 'inherit',
    borderColor: 'currentColor',
    backgroundColor: 'transparent',
    filter: 'none',
    '& [data-page-ink]': { color: 'inherit' },
    '&:hover, &:active, &.active': { backgroundColor: hover },
    '& .MuiTouchRipple-ripple': { color: oppositeAbsolute(theme, ink, hover) },
  },
});

/** The same in a tooltip's bubble, only where it is of the other mode than the page: light ink on a light page, or dark on dark. */
export const quietButtonsInBubble = (theme: Theme, fill: string, ink: string): CSSObject =>
  oppositeAbsolute(theme, ink, fill) === oppositeAbsolute(theme, theme.palette.text.primary, theme.palette.background.paper)
    ? {}
    : quietButtonsOn(theme, '.MuiTooltip-tooltip', ink, alpha(ink, theme.palette.action.hoverOpacity));
