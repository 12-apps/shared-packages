import type { DrawerBaseProps, DrawerContentBaseProps, DrawerHeaderBaseProps, DrawerPaperLength } from './Drawer.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { DrawerAnchor, DrawerPaperLength, DrawerPaperStyle, DrawerVariant } from './Drawer.base';

/** `auto` is the content's own size. React Native has no `calc()`, so a string holds one length. */
export type DrawerLength = 'auto' | DrawerPaperLength;

/**
 * The native `Drawer`: the shared contract over React Native's own `Modal`.
 *
 * The web's `persistent`, `temporary`, `keepMounted`, `paperSx`, `className`
 * and DOM attributes are left out, so a native caller cannot ask for what a
 * device does not draw. See NATIVE-NOTES.md.
 */
export interface DrawerProps extends DrawerBaseProps, TestIdProps {
  width?: DrawerLength;
  height?: DrawerLength;
  /**
   * Whether the drawer scrolls what does not fit. A `DrawerContent` directly
   * inside scrolls by itself, and the drawer only by what a short room is
   * missing; behind a wrapper the drawer scrolls all of it, foot included. Turn this off when a child of the drawer fits itself to
   * the paper and scrolls inside. Default true.
   */
  scroll?: boolean;
  /** The accessible name, on the paper. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export interface DrawerHeaderProps extends DrawerHeaderBaseProps, TestIdProps {}

export interface DrawerContentProps extends DrawerContentBaseProps, TestIdProps {}
