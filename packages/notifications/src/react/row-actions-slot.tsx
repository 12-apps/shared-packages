/**
 * The host's controls on an inbox row, drawn BESIDE the row's own target.
 *
 * Its width decision is a CONTAINER query on the slot, never the viewport, so
 * a 400 px drawer is judged by the room it actually has. The controls are the
 * host's: on the web a narrow slot holds each to the touch floor, and on a
 * device, where nothing can restyle a child, each brings its own size.
 */
import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';

/** Up to 600 px of slot a control is held to the 40 px touch floor; under 240 each takes the whole row. */
const NARROW = [
  { width: 'px(601)', minTapSize: 'px(40)' },
  { width: 240, columns: 1 },
] as const;

/**
 * A sibling of the row's target, after it in tab order: a control here is never
 * nested in the target and a click here never reaches it.
 */
export function RowActionsSlot({
  label,
  testId,
  children,
}: {
  label: string;
  testId: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <Box basis="100%" minWidth={0} container="row-actions">
      <Box
        role="group"
        aria-label={label}
        data-testid={testId}
        direction="row"
        wrap
        align="center"
        gap={1}
        minWidth={0}
        below={NARROW}
      >
        {children}
      </Box>
    </Box>
  );
}
