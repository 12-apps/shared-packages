import { uiColorOf, type UiColorKey } from './ui-color';
import { useUiTheme } from './use-ui-theme.native';

/** One colour of the nearest provider's theme: `useUiColor('background.default')`. */
export function useUiColor(key: UiColorKey): string {
  return uiColorOf(useUiTheme().palette, key);
}
