import { type InkTheme } from './ink-for';
import { wordHere } from './words-on-fill';

type HelperTheme = InkTheme & { palette: { text: { primary: string; secondary: string } } };

/** The quiet ink of the line under a field, MUI's own on the page and the nearest one that reads inside a filled `Box`; an error or a disabled field keeps MUI's. */
export const helperInkSx = (theme: HelperTheme): Record<string, { color: string }> => ({
  '&:not(.Mui-error):not(.Mui-disabled)': { color: wordHere(theme, 'secondary') },
});
