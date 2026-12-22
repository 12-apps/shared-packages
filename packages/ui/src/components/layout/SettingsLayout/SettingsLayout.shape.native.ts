import { useWindowDimensions } from 'react-native';

import type { SettingsNavVariant, SettingsRailBreakpoint } from './SettingsLayout.base';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { isBreakpointUp } from '../../../tokens/breakpoints';

/** Which of the web's shapes the window's width calls for. One tree, judged once a render. */
export interface SettingsShape {
  /** The rail has its own column, beside the panel. */
  readonly wide: boolean;
  /** The rail is folded behind the `switcher`'s disclosure. */
  readonly folded: boolean;
  /** The `drilldown`'s list is the page: its rows are touch targets, and the panel is out of sight. */
  readonly list: boolean;
  /** That list has room for two columns. */
  readonly twoColumns: boolean;
  /** The open section is the page: the way back and the chips stand in for the rail. */
  readonly section: boolean;
}

/**
 * The web's media queries read the window, so this does too, and the first
 * frame is already the right shape: no layout event is waited for.
 */
export function useSettingsShape(breakpoint: SettingsRailBreakpoint, variant: SettingsNavVariant, atIndex: boolean): SettingsShape {
  const { width } = useWindowDimensions();
  const { breakpoints } = useUiTheme();
  const wide = isBreakpointUp(width, typeof breakpoint === 'number' ? breakpoint : breakpoints[breakpoint]);
  const list = !wide && variant === 'drilldown' && atIndex;
  return {
    wide,
    folded: !wide && variant === 'switcher',
    list,
    twoColumns: list && isBreakpointUp(width, breakpoints.md),
    section: !wide && variant === 'drilldown' && !atIndex,
  };
}
