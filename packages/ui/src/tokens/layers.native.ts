/**
 * `@12-apps/ui/tokens/layers` on React Native: the stack ladder's numbers, and
 * the z-index an overlay above a stack of sheets takes, read from the native
 * theme (`useUiTheme()`) instead of a MUI `Theme`. Why the headroom exists is
 * written in `./layers.ts`.
 */
import { STACKED_OVERLAY_HEADROOM } from './layers.core';
import type { UiTheme } from './theme';

export {
  MODAL_STACK_BASE_Z_INDEX,
  MODAL_STACK_Z_INDEX_STEP,
  STACKED_OVERLAY_CLEARED_LEVELS,
  STACKED_OVERLAY_HEADROOM,
} from './layers.core';

/**
 * The z-index for a surface that must stay on top of a stack of sheets — a
 * dropdown, a picker panel, a menu. Read from the theme so a host that moved
 * `zIndex.modal` keeps the same relationship.
 *
 * ```tsx
 * const theme = useUiTheme();
 * <View style={{ zIndex: stackedOverlayZIndex(theme) }} />
 * ```
 */
export const stackedOverlayZIndex = (theme: Pick<UiTheme, 'zIndex'>): number =>
  theme.zIndex.modal + STACKED_OVERLAY_HEADROOM;
