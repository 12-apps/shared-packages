import { useTheme } from '@mui/material/styles/index.js';

import { uiColorOf, type UiColorKey } from './ui-color';

/**
 * One colour of the theme around: `useUiColor('background.default')`.
 *
 * The same value `useUiTheme().palette` holds under that path, read straight
 * off MUI's theme. For a screen that needs a colour as a VALUE (a browser
 * `theme-color`, a canvas, an SVG attribute) and nothing else of the theme:
 * `useUiTheme()` derives all of it, and its reader is downloaded with it
 * (FUT-8337). A component that takes a colour as a prop still gets its token.
 */
export function useUiColor(key: UiColorKey): string {
  const { palette } = useTheme();
  return uiColorOf({ ...palette, danger: palette.error }, key);
}
