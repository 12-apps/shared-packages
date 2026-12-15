import React from 'react';

import type { WidthQueryProps } from './WidthQuery.types';
import { resolveTestId } from '../../../platform/test-id';

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/**
 * A box that tells its children how wide it is: the web reading of a
 * `@container (max-width: …)` rule, for a layout a renderer without container
 * queries must also draw. The first width is read in a layout effect, before
 * the browser paints, so the first frame is already the right layout; a
 * `ResizeObserver` keeps it current.
 *
 * The box is a block of no styling of its own: it takes the width its parent
 * gives it, like any block.
 */
export const WidthQuery: React.FC<WidthQueryProps> = ({ children, ...testIdProps }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState<number | null>(null);

  useIsoLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    setWidth(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry !== undefined) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-testid={resolveTestId(testIdProps)}>
      {children(width)}
    </div>
  );
};
