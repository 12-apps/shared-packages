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

/** The native parts take only the neutral props: no `style`. */
export type AppFrameProps = AppFrameBaseProps;
export type AppFrameRowProps = AppFrameRowBaseProps;
export type AppFrameColumnProps = AppFrameColumnBaseProps;
export type AppFrameMainProps = AppFrameMainBaseProps;
