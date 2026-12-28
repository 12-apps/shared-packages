/**
 * THE GROUND OF A RAISED SURFACE: the theme's paper, and nothing over it (FUT-7379).
 *
 * In dark, MUI draws a white wash over a raised `Paper` as its
 * `background-image`, stronger the higher it stands. A host tunes its inks for
 * the plain paper, so on a dialog (elevation 24) every one of them lost about
 * 40% of its contrast. A dialog, sheet, drawer, menu or popover is told from
 * the page by its scrim, edge and shadow, so it paints the plain paper.
 *
 * It lives here and not in a `MuiPaper` theme rule for two reasons: a host may
 * build its own MUI theme, which no rule of ours reaches; and an elevation-1
 * card keeps the wash, the one thing that parts it from the page.
 */

/** Spread FIRST in a paper's styles: a variant that draws a gradient of its own still wins. */
export const PLAIN_PAPER = { backgroundImage: 'none' } as const;

/** The `sx` of a MUI `Menu` or `Popover`, whose paper is the root's direct child. */
export const PLAIN_POPUP = { '& > .MuiPaper-root': PLAIN_PAPER } as const;

/**
 * The share of white MUI lays over a dark paper at elevation 1, a card's: the
 * lightest paper anything is written on, now that the higher ones are plain.
 */
export const CARD_DARK_LIFT = 0.051;
