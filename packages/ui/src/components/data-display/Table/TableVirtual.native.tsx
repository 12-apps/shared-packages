import React from 'react';
import { FlatList, View } from 'react-native';

import { rowReactKey } from '../../../utils/row-identity';
import { windowFor } from '../../utility/VirtualList/VirtualList.native';

import { rowKeyOf } from './Table.model';
import { TABLE_OVERSCAN } from './Table.virtual';
import type { TableProps } from './Table.types.native';

/**
 * The virtual body (`virtualScrolling` with a numeric `containerHeight`), on
 * React Native's own virtualization, as `VirtualList` does: every row is
 * `pitch` dp tall, so `getItemLayout` places each one without measuring it,
 * and `overscan` becomes `FlatList`'s window through `windowFor`. The header
 * sits above the list, so it stays put whatever `stickyHeader` says.
 */
export const VirtualRows: React.FC<{
  props: TableProps;
  height: number;
  pitch: number;
  width: number;
  testID: string;
  header: React.ReactNode;
  renderAt: (rowData: Record<string, unknown>, index: number) => React.ReactNode;
}> = ({ props, height, pitch, width, testID, header, renderAt }) => {
  const { data = [], rowKeyExtractor, overscan = TABLE_OVERSCAN } = props;
  const windowing = windowFor(height, Math.ceil(height / pitch), pitch, overscan);
  return (
    <View style={{ width, height }}>
      {header}
      <FlatList
        testID={`${testID}-rows`}
        style={{ flex: 1 }}
        data={data}
        extraData={props.selectedRows}
        keyExtractor={(rowData, index) => rowReactKey(rowKeyOf(rowData, index, rowKeyExtractor))}
        renderItem={({ item, index }) => (
          // Each cell holds its row to the pitch `getItemLayout` placed it at, a caller's `renderRow` too.
          <View style={{ height: pitch, overflow: 'hidden' }}>{renderAt(item, index)}</View>
        )}
        getItemLayout={(_rows, index) => ({ length: pitch, offset: pitch * index, index })}
        {...windowing}
      />
    </View>
  );
};
