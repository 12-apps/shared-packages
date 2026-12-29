import React from 'react';
import { View } from 'react-native';

import type { UiTheme } from '../../../tokens/theme';
import { Skeleton } from '../../layout/Skeleton/Skeleton.native';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_INK } from './Table.ink';
import {
  TABLE_DENSITY_METRICS,
  TABLE_EMPTY_PADDING,
  TABLE_SKELETON_HEIGHT,
  TABLE_SKELETON_ROWS,
} from './Table.metrics';
import type { ColumnConfig, TableDensity } from './Table.types.native';
import { fixedAt, type FixedColumn } from './TableFixed.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** The loading state: five rows of one bar per column, at the columns' widths and on their ground. */
export const LoadingRows: React.FC<{
  theme: UiTheme;
  columns: ColumnConfig[];
  widths: number[];
  leading: number;
  density: TableDensity;
  fixed?: FixedColumn;
  testID: string;
}> = ({ theme, columns, widths, leading, density, fixed, testID }) => {
  const [py, px] = TABLE_DENSITY_METRICS[density].cellPadding;
  return (
    <View testID={`${testID}-loading`}>
      {Array.from({ length: TABLE_SKELETON_ROWS }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {leading > 0 && <View style={{ width: leading }} />}
          {widths.map((width, column) =>
            fixedAt(column, fixed, {}, String(column), (
            <View
              key={column}
              style={[
                { width, paddingVertical: dp(theme, py), paddingHorizontal: dp(theme, px) },
                columns[column]?.shaded ? { backgroundColor: theme.palette.action.hover } : undefined,
              ]}
            >
              <Skeleton variant="text" height={dp(theme, TABLE_SKELETON_HEIGHT)} />
            </View>
            )),
          )}
        </View>
      ))}
    </View>
  );
};

/** The empty state: `emptyText` centred under the header. */
export const EmptyState: React.FC<{ theme: UiTheme; emptyText: string; testID: string }> = ({
  theme,
  emptyText,
  testID,
}) => (
  <View testID={`${testID}-empty`} style={{ paddingVertical: dp(theme, TABLE_EMPTY_PADDING), alignItems: 'center' }}>
    <Text color={TABLE_INK.emptyText} align="center">
      {emptyText}
    </Text>
  </View>
);
