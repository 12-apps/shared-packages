import * as React from 'react';
import { View } from 'react-native';

import { COLUMNS_BOX_FILL, COLUMNS_FLEX_ALIGN, columnCells, columnShares, isColumnsWide } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../WidthQuery/useMeasure.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** A child's own key (`Children.toArray` gives every element one), else its place. */
const cellKey = (child: React.ReactNode, index: number): React.Key =>
  React.isValidElement(child) && child.key !== null ? child.key : index;

/**
 * The native `Columns`: Yoga has no grid and no container query, so the box
 * measures itself (`onLayout`, through `useMeasure`) and decides wide or narrow from that width, as
 * the web does. Every child sits in a cell that is a DIRECT child of the box,
 * keyed by the child's own key, in both layouts: crossing `from`, the first
 * measure, or a sibling coming or going only restyles the cells and never
 * re-parents (so never remounts) a child. Below `from`, and until the first
 * measure, the box is a column, the web's narrow default. From `from` up it is
 * a wrapping row whose cells are percentages of the box and a grow
 * (`columnCells`), never px from the measure, so nothing the measure rounds or
 * lags can wrap a column early or hold a box at a stale width.
 */
export const Columns = React.forwardRef<View, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useUiTheme();
    const { width, onLayout } = useMeasure<View>();
    const space = theme.spacing(gap);
    const shares = columnShares(columns);
    const cells = width !== null && isColumnsWide(width, from) ? columnCells(width, shares, space) : null;
    const boxStyle = cells
      ? { flexDirection: 'row' as const, flexWrap: 'wrap' as const, columnGap: space, rowGap: space, alignItems: COLUMNS_FLEX_ALIGN[align] }
      : { flexDirection: 'column' as const, gap: space };

    return (
      <View ref={ref} testID={resolveTestId(testIdProps)} onLayout={onLayout} style={[COLUMNS_BOX_FILL, boxStyle]}>
        {React.Children.toArray(children).map((child, index) => (
          <View key={cellKey(child, index)} style={cells ? { ...cells[index % cells.length], flexShrink: 0, minWidth: 0 } : undefined}>
            {child}
          </View>
        ))}
      </View>
    );
  },
);

Columns.displayName = 'Columns';
(Columns as InlineLevel).inlineLevel = false;
