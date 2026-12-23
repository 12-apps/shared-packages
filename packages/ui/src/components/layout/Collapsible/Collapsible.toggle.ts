import * as React from 'react';

import type { CollapsibleBaseProps } from './Collapsible.base';

/**
 * Reports `open` when it or `disabled` changes, unless the panel is disabled.
 * The handler is read from a ref: an inline one is new on every render, and
 * one that sets state would otherwise be called again and again.
 */
export function useToggleReport(open: boolean, disabled: boolean, onToggle: CollapsibleBaseProps['onToggle']): void {
  const latest = React.useRef(onToggle);
  React.useEffect(() => {
    latest.current = onToggle;
  });
  React.useEffect(() => {
    if (!disabled) latest.current?.(open);
  }, [open, disabled]);
}
