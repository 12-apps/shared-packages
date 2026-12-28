import type * as React from 'react';
import { useLayoutEffect, useState } from 'react';

import { useTheme } from '@mui/material/styles/index.js';

import { pageAround } from '../../../tokens/page-around';

/**
 * Whether the names stand on the page's own ground: always on the page; on a surface round the grid (a gradient Card)
 * only while a narrow container pins them, since then the column paints that ground (`frameSx`). The container query
 * decides it, so it is read back from the corner cell, which is pinned with the names.
 */
export function useNamesPinned(rootRef: React.RefObject<HTMLElement | null>): boolean {
  const onSurface = pageAround(useTheme()) !== undefined;
  const [pinned, setPinned] = useState(false);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const corner = root?.querySelector('[data-sg-corner]');
    if (!onSurface || !root || !corner) return undefined;
    const read = (): void => setPinned(getComputedStyle(corner).position === 'sticky');
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(root);
    return () => observer.disconnect();
  }, [onSurface, rootRef]);
  return pinned || !onSurface;
}
