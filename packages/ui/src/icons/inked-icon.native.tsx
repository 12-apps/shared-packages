import * as React from 'react';

import { Icon } from './Icon.native';

/**
 * The caller's icon as given, except the house `Icon` with no colour of its own,
 * which takes `color`: React Native has no `currentColor` to inherit it with.
 */
export function inkedIcon(icon: React.ReactNode, color: string): React.ReactNode {
  if (!React.isValidElement<{ color?: string }>(icon) || icon.type !== Icon || icon.props.color) return icon;
  return React.cloneElement(icon, { color });
}
