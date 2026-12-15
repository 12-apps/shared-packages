import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { COLUMNS_BOX_FILL, COLUMNS_GRID_ALIGN, columnsTemplate, isColumnsWide } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/** The root font size in px, which a `rem` length is a multiple of; 16 where none is computed. */
const rootFontPx = (node: Element): number =>
  Number.parseFloat(node.ownerDocument.defaultView?.getComputedStyle(node.ownerDocument.documentElement).fontSize ?? '') || 16;

/** `from` in px as drawn: through `rem`, as every design length here is, so a larger base font raises it. */
const thresholdPx = (theme: Theme, from: number, node: Element): number => Number.parseFloat(rem(theme, from)) * rootFontPx(node);

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null): void {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

/**
 * The web `Columns`: a grid that is one column until the box ITSELF is `from`
 * wide, then the given fractions. The box measures its own width, as the
 * native box does: in a layout effect first, so the first paint is already
 * right, then on every resize through a ResizeObserver. It is no CSS
 * container: an `inline-size` container has no width from its content, so
 * under a shrink-to-fit ancestor (a centred box, or a `maxWidth` box inside
 * one) it collapsed to 0. Measured, such a box is as wide as its content, as
 * native's is. The box fills its parent the same way on both renderers
 * (`COLUMNS_BOX_FILL`).
 */
export const Columns = React.forwardRef<HTMLDivElement, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useTheme();
    const box = React.useRef<HTMLDivElement | null>(null);
    const [wide, setWide] = React.useState(false);
    const setBox = React.useCallback(
      (node: HTMLDivElement | null) => {
        box.current = node;
        assignRef(ref, node);
      },
      [ref],
    );

    React.useLayoutEffect(() => {
      const node = box.current;
      if (node === null) return undefined;
      const measure = () => setWide(isColumnsWide(node.getBoundingClientRect().width, thresholdPx(theme, from, node)));
      measure();
      if (typeof ResizeObserver === 'undefined') return undefined;
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }, [theme, from]);

    return (
      <MuiBox
        ref={setBox}
        data-testid={resolveTestId(testIdProps)}
        sx={{
          ...COLUMNS_BOX_FILL,
          display: 'grid',
          gridTemplateColumns: wide ? columnsTemplate(columns) : 'minmax(0, 1fr)',
          gap: theme.spacing(gap),
          alignItems: COLUMNS_GRID_ALIGN[align],
        }}
      >
        {children}
      </MuiBox>
    );
  },
);

Columns.displayName = 'Columns';
