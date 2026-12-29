import { Box } from '@12-apps/ui/layout/Box';
import type { JSX } from 'react';

/** Drawn INSIDE a row: the list around it clips a ring drawn outside. */
export const INSET_FOCUS_RING = { width: 2, offset: -3 } as const;

interface EdgeBarProps {
  color: 'primary' | 'warning';
  width: 3 | 4;
}

/** The bar down a row's left edge (the chosen row, a refused one), over the row and moving nothing in it. */
export function EdgeBar({ color, width }: EdgeBarProps): JSX.Element {
  return <Box position="absolute" top={0} bottom={0} left={0} bordered="left" borderWidth={width} borderColor={color} />;
}
