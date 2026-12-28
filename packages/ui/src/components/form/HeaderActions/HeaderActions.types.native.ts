import type { HeaderActionBaseItem, HeaderActionsBaseProps } from './HeaderActions.base';
import type { HeaderButtonProps } from '../HeaderButton/HeaderButton.types.native';

/** One page-header action: the shared shape, plus the native button's own words. */
export interface HeaderActionItem extends HeaderActionBaseItem {
  /** For the PRIMARY rendering. Ignored inside the menu. */
  variant?: HeaderButtonProps['variant'];
  /** For the PRIMARY rendering. Ignored inside the menu. */
  color?: HeaderButtonProps['color'];
}

export type HeaderActionsProps = HeaderActionsBaseProps<HeaderActionItem>;
