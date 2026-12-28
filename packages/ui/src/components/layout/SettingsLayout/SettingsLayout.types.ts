import type { ElementType } from 'react';

import type { SettingsLayoutBaseProps } from './SettingsLayout.base';

export type {
  SettingsEmptySearchAction,
  SettingsNavGroup,
  SettingsNavItem,
  SettingsNavStatus,
  SettingsNavVariant,
  SettingsRailBreakpoint,
  SettingsRailVariant,
} from './SettingsLayout.base';

/** Props for {@link SettingsLayout}: the shared contract, plus how the web draws a link. */
export interface SettingsLayoutProps extends SettingsLayoutBaseProps {
  /**
   * Element type used to render an item that has an `href` (e.g. a Next.js
   * `Link`). Rendered as the `ListItemButton` `component`, so navigation stays a
   * single interactive element. Items without `href` fall back to `onSelectItem`.
   */
  linkComponent?: ElementType;
}
