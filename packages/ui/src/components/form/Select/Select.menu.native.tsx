import type * as React from 'react';
import type { View } from 'react-native';

import { Select } from './Select.native';
import type { MenuSelectProps } from './Select.types.native';

/**
 * The native `MenuSelect`: the native `Select` itself. The web keeps two
 * components because its `Select` carries a search box a bundle may not want;
 * the native `Select` is a menu whatever the count, so there is nothing to
 * leave out, and a screen that imports either gets the same control.
 */
export const MenuSelect: React.ForwardRefExoticComponent<
  MenuSelectProps & React.RefAttributes<View>
> = Select as React.ForwardRefExoticComponent<MenuSelectProps & React.RefAttributes<View>>;
