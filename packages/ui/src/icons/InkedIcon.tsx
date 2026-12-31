import * as React from 'react';

import { iconFill } from './icon-color';
import type { InkedIconProps } from './InkedIcon.types';
import { resolveTestId } from '../platform/test-id';
import { useUiTheme } from '../provider/use-ui-theme';

/**
 * The colour of an icon a component is HANDED as a node: a house colour for any
 * icon inside that states none, which it inherits. A component that draws the
 * icon itself writes `<Icon color>`.
 */
export function InkedIcon({ color, disabled = false, children, ...ids }: InkedIconProps): React.JSX.Element {
  const theme = useUiTheme();
  const ink = disabled ? theme.palette.text.disabled : iconFill(theme, color, 'inherit');
  return (
    <span data-testid={resolveTestId(ids)} style={{ display: 'inline-flex', flexShrink: 0, color: ink }}>
      {children}
    </span>
  );
}
