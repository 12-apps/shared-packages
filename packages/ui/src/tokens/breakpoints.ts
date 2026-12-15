/**
 * THE WIDTHS A SCREEN CHANGES ITS LAYOUT AT, FOR BOTH RENDERERS.
 *
 * MUI's default `theme.breakpoints.values`, exactly: the web reads the host's
 * own values through `uiThemeFromMui`, native reads this table through
 * `createUiTheme`. `layout/Container`'s native build has always drawn its
 * column limits from these numbers (`Container.metrics.ts`), so they are the
 * ones a native screen already lays out against.
 *
 * In px on the web and dp on native: both are the CSS-pixel unit.
 */
export type UiBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export const BREAKPOINTS: Readonly<Record<UiBreakpoint, number>> = {
  xs: 0,
  sm: 600,
  md: 900,
  lg: 1200,
  xl: 1536,
};

/** The runtime list, smallest first, for story controls and exhaustive tests. */
export const BREAKPOINT_KEYS = ['xs', 'sm', 'md', 'lg', 'xl'] as const satisfies readonly UiBreakpoint[];

/**
 * MUI's `down(key)`: strictly narrower than the breakpoint. The web writes
 * it as `max-width: <value - 0.05>px`, so a 600px window is NOT `down('sm')`.
 */
export const isBreakpointDown = (width: number, value: number): boolean => width < value;

/** MUI's `up(key)`: the breakpoint's width or wider. */
export const isBreakpointUp = (width: number, value: number): boolean => width >= value;
