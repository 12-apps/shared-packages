import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { COLUMNS_BOX_FILL, COLUMNS_FLEX_ALIGN, columnShares, columnWidths, isColumnsWide, settledWidth } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** A child's own key (`Children.toArray` gives every element one), else its place. */
const cellKey = (child: React.ReactNode, index: number): React.Key =>
  React.isValidElement(child) && child.key !== null ? child.key : index;

/**
 * The native `Columns`: Yoga has no grid and no container query, so the box
 * measures itself (`onLayout`). Every child sits in a cell that is a DIRECT
 * child of the box, keyed by the child's own key, in both layouts: crossing
 * `from`, the first measure, or a sibling coming or going only restyles the
 * cells and never re-parents (so never remounts) a child. Below `from`, and
 * until the first measure, the box is a column, the web's narrow default.
 * From `from` up it is a wrapping row, and each cell is its column's width in
 * px (the measured width less the gaps, split by the shares): an extra child
 * wraps to a new line one column wide, as a grid flows it. A new measure
 * within a px of the last one, on the same side of `from`, is ignored
 * (`settledWidth`), so a box its cells size settles instead of shrinking.
 */
export const Columns = React.forwardRef<View, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useUiTheme();
    const [width, setWidth] = React.useState<number | null>(null);
    const onLayout = React.useCallback(
      (event: LayoutChangeEvent) => {
        const next = event.nativeEvent.layout.width;
        setWidth((previous) => settledWidth(previous, next, from));
      },
      [from],
    );
    const space = theme.spacing(gap);
    const shares = columnShares(columns);
    const widths = width !== null && isColumnsWide(width, from) ? columnWidths(width, shares, space) : null;
    const boxStyle = widths
      ? { flexDirection: 'row' as const, flexWrap: 'wrap' as const, columnGap: space, rowGap: space, alignItems: COLUMNS_FLEX_ALIGN[align] }
      : { flexDirection: 'column' as const, gap: space };

    return (
      <View ref={ref} testID={resolveTestId(testIdProps)} onLayout={onLayout} style={[COLUMNS_BOX_FILL, boxStyle]}>
        {React.Children.toArray(children).map((child, index) => (
          <View key={cellKey(child, index)} style={widths ? { width: widths[index % widths.length], minWidth: 0 } : undefined}>
            {child}
          </View>
        ))}
      </View>
    );
  },
);

Columns.displayName = 'Columns';
