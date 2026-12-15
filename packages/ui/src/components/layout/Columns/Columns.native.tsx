import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { COLUMNS_FLEX_ALIGN, columnRows, columnShares, isColumnsWide } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native `Columns`: Yoga has no grid and no container query, so the box
 * measures itself (`onLayout`) and lays the children out in flex rows once it
 * is `from` wide. Until the first measure it is one column, the web's own
 * narrow default. A column is `flexBasis: 0` with `minWidth: 0`, the flex
 * reading of `minmax(0, <n>fr)`: its share of the row, never pushed wider by
 * its content. In one column `align` does nothing, as on the web, where a
 * one-track grid's `align-items` only moves a child within its own row.
 */
export const Columns = React.forwardRef<View, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useUiTheme();
    const [width, setWidth] = React.useState<number | null>(null);
    const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
    const space = theme.spacing(gap);
    const alignItems = COLUMNS_FLEX_ALIGN[align];
    const wide = width !== null && isColumnsWide(width, from);
    const items = React.Children.toArray(children);
    const shares = columnShares(columns);

    return (
      <View ref={ref} testID={resolveTestId(testIdProps)} onLayout={onLayout} style={{ gap: space }}>
        {wide
          ? columnRows(items, shares.length).map((row, r) => (
              <View key={r} style={{ flexDirection: 'row', columnGap: space, alignItems }}>
                {row.map((child, c) => (
                  <View key={c} style={{ flexGrow: shares[c], flexShrink: 1, flexBasis: 0, minWidth: 0 }}>
                    {child}
                  </View>
                ))}
              </View>
            ))
          : items}
      </View>
    );
  },
);

Columns.displayName = 'Columns';
