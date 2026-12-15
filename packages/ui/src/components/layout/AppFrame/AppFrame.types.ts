export type {
  AppFrameBarSlot,
  AppFrameBaseProps,
  AppFrameBottomBar,
  AppFrameBreakpoint,
  AppFrameColumnBaseProps,
  AppFrameMainBaseProps,
  AppFrameRowBaseProps,
  AppFrameSpacing,
} from './AppFrame.base';
import type {
  AppFrameBaseProps,
  AppFrameColumnBaseProps,
  AppFrameMainBaseProps,
  AppFrameRowBaseProps,
} from './AppFrame.base';

/** The web parts take only the neutral props: no `sx`, `style` or `className`. */
export type AppFrameProps = AppFrameBaseProps;
export type AppFrameRowProps = AppFrameRowBaseProps;
export type AppFrameColumnProps = AppFrameColumnBaseProps;
export type AppFrameMainProps = AppFrameMainBaseProps;
