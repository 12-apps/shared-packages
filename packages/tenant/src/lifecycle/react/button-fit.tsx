import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';

/**
 * Holds a button to the room its row has: as wide as its label asks, never
 * wider than the row. A device wraps the label only inside a holder that
 * gives way, and a browser lets a button go under its own padding only when
 * the holder stretches it and has no floor of its own.
 */
export function ButtonFit({ children }: { children: ReactNode }): JSX.Element {
  return <Box direction="column" shrink={1} minWidth={0}>{children}</Box>;
}
