import React from 'react';

import type { WidthQueryProps } from './WidthQuery.types';
import { useMeasure } from './useMeasure';
import { resolveTestId } from '../../../platform/test-id';

/**
 * A box that tells its children how wide it is: the web reading of a
 * `@container (max-width: …)` rule, for a layout a renderer without container
 * queries must also draw. The width is `useMeasure`'s: read in a layout
 * effect, before the browser paints, so the first frame is already the right
 * layout; a `ResizeObserver` keeps it current.
 *
 * The box is a block of no styling of its own: it takes the width its parent
 * gives it, like any block.
 */
export const WidthQuery: React.FC<WidthQueryProps> = ({ children, ...testIdProps }) => {
  const { ref, width } = useMeasure<HTMLDivElement>();
  return (
    <div ref={ref} data-testid={resolveTestId(testIdProps)}>
      {children(width)}
    </div>
  );
};
