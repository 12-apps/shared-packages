import { useWindowDimensions } from 'react-native';

import { useUiTheme } from './use-ui-theme.native';
import { isBreakpointDown, isBreakpointUp, type UiBreakpoint } from '../tokens/breakpoints';

/**
 * The native reading of a width: the window's, from `useWindowDimensions`,
 * against the same breakpoints the web's media query names. React Native has
 * no media query; the hook re-renders when the window turns or resizes.
 */
export function useBreakpointDown(key: UiBreakpoint): boolean {
  const { breakpoints } = useUiTheme();
  return isBreakpointDown(useWindowDimensions().width, breakpoints[key]);
}

/** `true` while the window is at least the theme's `key` breakpoint wide (MUI's `up`). */
export function useBreakpointUp(key: UiBreakpoint): boolean {
  const { breakpoints } = useUiTheme();
  return isBreakpointUp(useWindowDimensions().width, breakpoints[key]);
}
