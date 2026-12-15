/**
 * THE ACCENT CARD: a quiet card with one coloured edge, for a notice that
 * belongs in the page's flow (a step still to do, a prerequisite) rather than
 * over it.
 *
 * A 1px divider border all round, a 4px left edge in the accent's main colour,
 * corners at 1.5 times the theme's base radius, and 14px by 16px of padding.
 * It draws no shadow, on either renderer. Plain numbers in spacing units and
 * radius multiples, so each renderer reads them through its own theme.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */
export type CardAccent = 'warning' | 'info' | 'success' | 'error';

/** What an accent card is drawn on: the paper surface, or whatever is under it. */
export type CardSurface = 'paper' | 'transparent';

/** The elements a card may be on the web. Native draws a `View` for each. */
export type CardElement = 'div' | 'section' | 'article' | 'aside' | 'li';
