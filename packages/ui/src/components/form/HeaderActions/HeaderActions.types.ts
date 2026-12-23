import type { HeaderActionBaseItem, HeaderActionsBaseProps } from './HeaderActions.base';
import type { HeaderButtonProps } from '../HeaderButton';

/** One page-header action: the shared shape, plus MUI's words for its button. */
export interface HeaderActionItem extends HeaderActionBaseItem {
  /** MUI variant for the PRIMARY rendering. Ignored inside the menu. */
  variant?: HeaderButtonProps['variant'];
  /** MUI color for the PRIMARY rendering. Ignored inside the menu. */
  color?: HeaderButtonProps['color'];
}

/** Props for {@link HeaderActions}. */
export type HeaderActionsProps = HeaderActionsBaseProps<HeaderActionItem>;
