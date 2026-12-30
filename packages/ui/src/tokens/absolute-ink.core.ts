/**
 * THE TWO ABSOLUTES AND THE GREY RAMP, at MUI's defaults, with no renderer
 * behind them.
 *
 * Apart from `./ink.core.ts` because every contrast answer reads these two,
 * while the named sets there are read by one component each: in one file, a page
 * that draws a single button downloads a code editor's chrome (FUT-9367). This
 * file imports nothing.
 */

/** The two absolutes, for a renderer with no palette to read them from. */
export const ABSOLUTE_INK = { black: '#000', white: '#fff' } as const;

/** The grey ramp's steps the neutral tones are drawn from (MUI's). */
export const NEUTRAL_RAMP = {
  50: '#fafafa',
  100: '#f5f5f5',
  200: '#eeeeee',
  300: '#e0e0e0',
  400: '#bdbdbd',
  500: '#9e9e9e',
  600: '#757575',
  700: '#616161',
  800: '#424242',
  900: '#212121',
} as const;
