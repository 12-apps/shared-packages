import type { SheetBaseProps } from './Sheet.base';
import type { TestIdProps } from '../../../platform/test-id';
import type { DrawerPaperLength, DrawerPaperStyle } from '../../layout/Drawer/Drawer.base';

/**
 * The paper's shape, and no more of a `style`: its colours are the theme's.
 * React Native has no `calc()` and no `min()`, so a length is a number of px,
 * a `%` or a viewport unit. A `maxHeight` or a `width` replaces the one of the
 * sheet's `size`; neither lets it pass the window.
 */
export interface SheetStyle extends DrawerPaperStyle {
  /** Read by a side sheet; a bottom one spans the window up to its `maxWidth`. */
  width?: DrawerPaperLength;
}

/**
 * The native `Sheet`: the shared contract over the panel a native `Drawer` is.
 *
 * The web's gestures, snap points, variants, effects and DOM props are left
 * out, so a native caller cannot ask for what a device does not draw. See
 * NATIVE-NOTES.md.
 */
export interface SheetProps extends SheetBaseProps, TestIdProps {
  /** The edge the sheet stands on. Default `bottom`. */
  position?: 'right' | 'bottom';
  /** A side sheet's width; a bottom one's tallest height, which it takes only when its content needs it. */
  size?: 'md' | 'lg' | 'xl';
  /** No effect: every native sheet is a modal window of its own, over whatever opened it. */
  zIndex?: number;
  /** No effect: every native sheet is modal, and its `title` always names it. */
  asDialog?: boolean;
  style?: SheetStyle;
}
