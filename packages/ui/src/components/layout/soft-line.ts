import { hairlineIn } from '../../tokens/drawn-in';

/** The line under a `soft` link's words, lighter than the words: a hairline in the brand's colour. */
export const softLineColor = (theme: { palette: { primary: { main: string } } }): string => hairlineIn(theme.palette.primary.main);
