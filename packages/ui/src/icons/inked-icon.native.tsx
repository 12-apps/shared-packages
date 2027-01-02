import * as React from 'react';

import { Icon, type IconProps } from './Icon.native';

/**
 * The caller's icon as given, except the house `Icon` with no colour of its own,
 * which takes `color`: React Native has no `currentColor` to inherit it with.
 */
export function inkedIcon(icon: React.ReactNode, color: string): React.ReactNode {
  if (!React.isValidElement<{ color?: string }>(icon) || icon.type !== Icon || icon.props.color) return icon;
  return React.cloneElement(icon, { color });
}

/** The house `Icon` held at `size`, whatever size it came with; any other icon, and no `size`, as given. */
export function sizedIcon(icon: React.ReactNode, size: IconProps['size']): React.ReactNode {
  if (size === undefined || !React.isValidElement<Pick<IconProps, 'size'>>(icon) || icon.type !== Icon) return icon;
  return React.cloneElement(icon, { size });
}
