import type { Theme } from '@mui/material/styles/index.js';

/**
 * THE PHONE-OR-TOUCH MEDIA QUERY, ONCE (web).
 *
 * A viewport under the theme's `md` (900 at the defaults) or a coarse pointer:
 * where an inline text action stops fitting a fingertip and takes its own
 * 40px line (`Button` `inline`), and where the separator that led into it
 * leaves (`Box` `below` `{ phoneOrTouch: true, hidden: true }`). Both read
 * this one string, so the action and its separator always change together.
 */
export const phoneOrTouchQuery = (theme: Theme): string => `${theme.breakpoints.down('md')}, (pointer: coarse)`;
