import { inkOn } from './hold-contrast';

/**
 * The ground of a hovered control that stands on a paper of its own: the theme's hover wash laid OVER that
 * paper. The bare wash would take the paper away, and leave the control's ink on whatever is behind it.
 */
export const paperHover = ({ palette }: { palette: { action: { hover: string }; background: { paper: string } } }): string =>
  inkOn(palette.action.hover, palette.background.paper);
