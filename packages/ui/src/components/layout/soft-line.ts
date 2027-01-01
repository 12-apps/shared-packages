import { alpha } from '../../tokens/color';

/** How much of the brand's colour a soft line keeps: MUI's own for an underlined link. */
const SOFT_LINE_ALPHA = 0.4;

/** The line under a `soft` link's words, lighter than the words: the brand's colour, let through. */
export const softLineColor = (theme: { palette: { primary: { main: string } } }): string => alpha(theme.palette.primary.main, SOFT_LINE_ALPHA);
