/**
 * A theme whose washes are STRONG. The package's own are so faint that an ink held on the bare paper reads on them too: a wash
 * the nav forgets to count is only seen where it moves the ground.
 */
import { paintedOver } from '../../../../tokens/hold-contrast';
import type { UiTheme } from '../../../../tokens/theme';

export const strong = (theme: UiTheme): UiTheme => {
  const wash = theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.4)';
  return { ...theme, palette: { ...theme.palette, action: { ...theme.palette.action, hover: wash, selected: wash, focus: wash } } };
};

/** What `washes` paint on the nav's paper, the lowest first. */
export const laid = ({ palette }: UiTheme, ...washes: string[]): string => washes.reduce((under, wash) => paintedOver([wash], [under]).join(), palette.background.paper);
