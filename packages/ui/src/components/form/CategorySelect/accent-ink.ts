/**
 * The accent colour the selected trigger, its clear × and the pinned chips are written in.
 *
 * Light mode keeps the darker shade of the brand. In dark mode that shade sits on a near-black
 * field: on the default brand the selected label read 3.1:1 and its × about 1.8:1 (FUT-9251), so
 * dark mode takes the lighter shade, which a white-labelled palette carries through the same way.
 */
export interface AccentInkPalette {
  mode: 'light' | 'dark';
  primary: { light: string; dark: string };
}

export const accentInk = (palette: AccentInkPalette): string =>
  palette.mode === 'dark' ? palette.primary.light : palette.primary.dark;
