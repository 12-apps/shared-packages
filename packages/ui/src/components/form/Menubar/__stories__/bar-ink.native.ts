import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { barLook } from '../Menubar.look.native';
import type { MenubarProps } from '../Menubar.types.native';

/**
 * The ink a logo names on the bar, as a native `Icon` does not inherit one.
 * A filled bar gives the ink of its own labels. A `glass` bar is mostly paper,
 * not the colour that ink is made for, so its logo takes the paper's text. A
 * clear bar shows the Storybook page, so its logo takes the page's own text
 * colour, `currentColor`, which the browser under this Storybook knows.
 */
export function useInkOf(bar: MenubarProps): string {
  const theme = useUiTheme();
  const { variant, glass = false, transparent = false } = bar;
  const clear = variant === 'glass' ? glass : transparent && variant !== 'gradient';
  if (clear) return 'currentColor';
  return variant === 'glass' ? theme.palette.text.primary : barLook(theme, bar).ink;
}
