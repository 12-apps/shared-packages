import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { COLUMNS_FLEX_ALIGN, columnRows, columnShares, isColumnsWide } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** A child's own key (`Children.toArray` gives every element one), else its place. */
const cellKey = (child: React.ReactNode, index: number): React.Key =>
  React.isValidElement(child) && child.key !== null ? child.key : index;

/**
 * The native `Columns`: Yoga has no grid and no container query, so the box
 * measures itself (`onLayout`). The tree is the same in both layouts (rows of
 * cells, each cell keyed by its child's key), so crossing `from`, or the first
 * measure, only restyles it and never remounts a child: what was typed, focus,
 * scroll and a running effect stay. Below `from`, and until the first measure,
 * a row is a column (`flexDirection: 'column'`), the web's own narrow default.
 * From `from` up a row is a flex row whose cells are `flexBasis: 0` with
 * `minWidth: 0`, the flex reading of `minmax(0, <n>fr)`: their share of the
 * row, never pushed wider by their content. A short last row is padded with
 * empty cells of the missing shares, so an extra child takes one column, as a
 * grid flows it. In one column `align` does nothing, as on the web, where a
 * one-track grid's `align-items` only moves a child within its own row.
 */
export const Columns = React.forwardRef<View, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useUiTheme();
    const [width, setWidth] = React.useState<number | null>(null);
    const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
    const space = theme.spacing(gap);
    const wide = width !== null && isColumnsWide(width, from);
    const shares = columnShares(columns);
    const rows = columnRows(React.Children.toArray(children), shares.length);
    const rowStyle = wide
      ? { flexDirection: 'row' as const, gap: space, alignItems: COLUMNS_FLEX_ALIGN[align] }
      : { flexDirection: 'column' as const, gap: space };
    const cellStyle = (c: number) => (wide ? { flexGrow: shares[c], flexShrink: 1, flexBasis: 0, minWidth: 0 } : undefined);

    return (
      <View
        ref={ref}
        testID={resolveTestId(testIdProps)}
        onLayout={onLayout}
        style={{ alignSelf: 'stretch', gap: space }}
      >
        {rows.map((row, r) => (
          <View key={r} style={rowStyle}>
            {row.map((child, c) => (
              <View key={cellKey(child, c)} style={cellStyle(c)}>
                {child}
              </View>
            ))}
            {wide && shares.slice(row.length).map((_, s) => <View key={`pad-${s}`} style={cellStyle(row.length + s)} />)}
          </View>
        ))}
      </View>
    );
  },
);

Columns.displayName = 'Columns';
