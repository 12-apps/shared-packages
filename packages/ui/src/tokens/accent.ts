import type { Theme } from '@mui/material/styles/index.js';

import type { ColorValue, MuiColor } from './vocabulary';

export interface Accent {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
  /** The fill of a hovered solid under `contrastText`, on a theme that calculated one. */
  hover?: string;
}

/**
 * A colour name's four shades in the MUI theme.
 *
 * Its own module, and not `./scales`, because that one is the whole of
 * `@12-apps/ui/tokens`, theme-building overrides included: a reader of the
 * theme (`provider/ui-theme-from-mui.ts`) must not load it (FUT-8337).
 */
export function accentFor(theme: Theme, color: ColorValue): Accent {
  if (color === 'neutral') {
    const grey = theme.palette.grey;
    return {
      // Explicit fallbacks: the ramp is indexed, and under
      // `noUncheckedIndexedAccess` every stop is `string | undefined`.
      main: grey[600] ?? '#757575',
      light: grey[400] ?? '#bdbdbd',
      dark: grey[800] ?? '#424242',
      // Grey 600 carries white text in both themes.
      contrastText: '#fff',
    };
  }
  // Past the `neutral` return, `paletteKey` can only produce a `MuiColor` — but
  // its signature still admits `'grey'`, and TS cannot narrow a return type by
  // the argument. Naming the key here keeps the accent branch honestly typed
  // instead of casting the hole shut.
  const key: MuiColor = color === 'danger' ? 'error' : color;
  return theme.palette[key];
}
