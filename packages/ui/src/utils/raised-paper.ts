import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { raisedEdgeColor } from '../tokens/raised-paper.core';

/**
 * THE GROUND OF A RAISED SURFACE: the theme's paper, and nothing over it (FUT-7379).
 *
 * In dark, MUI draws a white wash over a raised `Paper` as its
 * `background-image`, stronger the higher it stands. A host tunes its inks for
 * the plain paper, so on a dialog (elevation 24) every one of them lost about
 * 40% of its contrast. A dialog, sheet, drawer, menu or popover is told from
 * the page by its scrim, edge and shadow, so it paints the plain paper, and
 * {@link raisedEdge} draws the edge.
 *
 * It lives here and not in a `MuiPaper` theme rule for two reasons: a host may
 * build its own MUI theme, which no rule of ours reaches; and an elevation-1
 * card keeps the wash, the one thing that parts it from the page.
 */

/**
 * Spread it in a paper's styles. It resets the variable MUI paints the wash
 * through, and not `background-image`, so an image that a caller, a variant or
 * a host's `MuiPaper` rule gives the paper is still drawn. MUI writes the
 * variable inline, hence `!important`.
 */
export const PLAIN_PAPER = { '--Paper-overlay': 'none !important' } as const;

/** The elevations MUI raises a dialog, a drawer, and a `Menu` or `Popover` to. */
export const DIALOG_ELEVATION = 24;
export const DRAWER_ELEVATION = 16;
export const POPUP_ELEVATION = 8;

/** Holds a raised surface's edge colour for what it draws inside: a ghost button takes its own edge from it. */
export const RAISED_EDGE_VAR = '--raised-edge';

/**
 * THE EDGE of a surface that has none of its own, by night: a hairline in the
 * colour the washed paper had, so it parts from what is behind it as well as
 * the wash did. By day it is nothing. An `outline` takes no room and leaves the
 * surface's shadow alone. `inset` draws it inside, where a parent would clip it.
 * `drawn: false`, for a surface with an edge of its own, only names the colour.
 * A paper whose colour cannot be measured (a CSS variable) gets none.
 */
export function raisedEdge(theme: Theme, elevation: number, options: { inset?: boolean; ground?: string; drawn?: boolean } = {}): CSSObject {
  if (theme.palette.mode !== 'dark' || elevation < 1) return {};
  try {
    const color = raisedEdgeColor(options.ground ?? theme.palette.background.paper, elevation);
    const named = { [RAISED_EDGE_VAR]: color };
    return options.drawn === false ? named : { ...named, outline: `1px solid ${color}`, outlineOffset: options.inset ? -1 : 0 };
  } catch {
    return {};
  }
}

/** The `sx` of a raised `Paper` with no edge of its own: plain, and edged by night. */
export const raisedPaper = (elevation: number, options?: { inset?: boolean }) =>
  [PLAIN_PAPER, (theme: Theme): CSSObject => raisedEdge(theme, elevation, options)] as const;

/** The styles of a menu's own paper, the root's direct child: a card inside an item keeps its lift. */
export const popupPaper = (theme: Theme, options?: Parameters<typeof raisedEdge>[2]): CSSObject => ({
  '& > .MuiPaper-root': { ...PLAIN_PAPER, ...raisedEdge(theme, POPUP_ELEVATION, options) } as CSSObject,
});

/** The `sx` of a MUI `Menu` or `Popover`, whose paper is the root's direct child. */
export const RAISED_POPUP = [
  { '& > .MuiPaper-root': PLAIN_PAPER },
  (theme: Theme): CSSObject => ({ '& > .MuiPaper-root': raisedEdge(theme, POPUP_ELEVATION) }),
] as const;

/**
 * The edge of MUI's own `Alert`, in its hue, by night: its fill is almost the
 * plain paper's colour, so on a raised surface nothing else draws its box.
 */
export const alertEdge =
  (severity: 'error' | 'warning') =>
  ({ palette }: Theme): CSSObject =>
    palette.mode === 'dark' ? { outline: `1px solid ${palette[severity].main}`, outlineOffset: -1 } : {};
