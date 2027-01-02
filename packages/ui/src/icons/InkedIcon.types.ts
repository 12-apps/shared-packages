import type * as React from 'react';

import type { IconInk } from './Icon.types';
import type { BoxPx } from '../components/layout/Box/box-px';
import type { ColorValue } from '../tokens/vocabulary';

export interface InkedIconProps {
  /** The house colour an icon with none of its own takes: the role's `main`, as `<Icon color>` draws it. */
  color: ColorValue;
  /** Which step of `color`, as `<Icon ink>`: `onFill` is the ink that reads on a control filled with the role. Default `main`. */
  ink?: IconInk;
  /**
   * The size the icon is held at, whatever size it came with: `px(N)`, that very
   * px at any text size, as `<Icon size>`. Omit to leave each icon its own. On a
   * device it reaches the house `Icon` handed to it directly, as the colour does.
   */
  size?: BoxPx;
  /** The theme's disabled ink in place of `color`, for the icon of a control that is off. Default `false`. */
  disabled?: boolean;
  /** The icon a caller hands over, whose props the drawing component does not choose. */
  children: React.ReactNode;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
