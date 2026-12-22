import type {
  SettingsLayoutBaseProps,
  SettingsSectionChipsBaseProps,
  SettingsStatusMarkerBaseProps,
  SettingsStatusWordBaseProps,
} from './SettingsLayout.base';

export type {
  SettingsEmptySearchAction,
  SettingsNavGroup,
  SettingsNavItem,
  SettingsNavStatus,
  SettingsNavVariant,
  SettingsRailBreakpoint,
  SettingsRailVariant,
} from './SettingsLayout.base';

/**
 * The native layout takes no `linkComponent`: an item's `href` ALONE makes its
 * row a link, and `indexHref` alone draws the way back, both moved through the
 * host's `NavigationProvider`. The rest is the web's.
 */
export type SettingsLayoutProps = SettingsLayoutBaseProps;

export type SettingsStatusMarkerProps = SettingsStatusMarkerBaseProps;
export type SettingsStatusWordProps = SettingsStatusWordBaseProps;

/**
 * The native strip takes no `linkComponent`: an item's `href` ALONE makes its
 * chip a link, moved through the host's `NavigationProvider`. The web draws a
 * link only when it has both, and a button otherwise. An item with no `href`
 * is a button here too, and calls `onSelectItem`; a link never calls it.
 */
export type SettingsSectionChipsProps = SettingsSectionChipsBaseProps;
