import type * as React from 'react';

import type { ColorValue } from '../tokens/vocabulary';

export interface InkedIconProps {
  /** The house colour an icon with none of its own takes: the role's `main`, as `<Icon color>` draws it. */
  color: ColorValue;
  /** The theme's disabled ink in place of `color`, for the icon of a control that is off. Default `false`. */
  disabled?: boolean;
  /** The icon a caller hands over, whose props the drawing component does not choose. */
  children: React.ReactNode;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
