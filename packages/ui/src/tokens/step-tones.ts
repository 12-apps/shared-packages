import { inkOver, type InkChoices } from './ink-over';

/** The slice of a theme both renderers share: MUI's on the web, `UiTheme` on native. */
export interface StepTonesTheme {
  palette: {
    mode: 'light' | 'dark';
    grey: Record<300 | 400 | 600 | 700, string>;
    text: { primary: string };
  };
}

/**
 * The fills of a numbered step that is neither done nor current (FUT-7124).
 *
 * The grey ramp is the same in both modes while `text.*` follows the mode, so a
 * fixed light step put near-white digits on light grey in dark mode. Light mode
 * keeps its two tones; dark mode takes the dark end of the ramp, lighter under
 * the pointer.
 */
export function stepFills({ palette }: StepTonesTheme): { idle: string; hover: string } {
  const dark = palette.mode === 'dark';
  return {
    /** The idle and disabled circle, and the idle connector. */
    idle: dark ? palette.grey[700] : palette.grey[300],
    /** The idle circle under the pointer. */
    hover: dark ? palette.grey[600] : palette.grey[400],
  };
}

/**
 * A digit's ink over a step's fill. Light mode states `lightInk` as it always
 * has; dark mode keeps it only while it reads on the fill ({@link inkOver}).
 */
export function stepInkOver(theme: StepTonesTheme, fill: string, lightInk: string, inks?: InkChoices): string {
  return theme.palette.mode === 'dark' ? inkOver([fill], lightInk, inks) : lightInk;
}
