import type {
  SettingsSectionChipsBaseProps,
  SettingsStatusMarkerBaseProps,
  SettingsStatusWordBaseProps,
} from './SettingsLayout.base';

export type { SettingsNavGroup, SettingsNavItem, SettingsNavStatus } from './SettingsLayout.base';

export type SettingsStatusMarkerProps = SettingsStatusMarkerBaseProps;
export type SettingsStatusWordProps = SettingsStatusWordBaseProps;

/**
 * The native strip takes no `linkComponent`: an item's `href` ALONE makes its
 * chip a link, moved through the host's `NavigationProvider`. The web draws a
 * link only when it has both, and a button otherwise. An item with no `href`
 * is a button here too, and calls `onSelectItem`; a link never calls it.
 */
export type SettingsSectionChipsProps = SettingsSectionChipsBaseProps;
