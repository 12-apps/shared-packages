import * as React from 'react';
import { View } from 'react-native';

import { LIST_TEST_ID } from './List.base';
import type { ListItemProps, ListProps } from './List.types.native';
import { rowLook } from './ListColumns.metrics';
import { ColumnsItem, ColumnsList, ListCell, RowsContext } from './ListColumns.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** A row of the list: a `View` with `role="listitem"` that draws nothing of its own but the padding and hairline it is asked for. */
function ListItem({ children, py, bordered, ...ids }: ListItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const rows = React.useContext(RowsContext);
  if (rows !== null) {
    return (
      <ColumnsItem {...ids} py={py} bordered={bordered} rows={rows}>
        {children}
      </ColumnsItem>
    );
  }
  return (
    <View role="listitem" testID={resolveTestId(ids)} style={rowLook({ py, bordered }, theme)}>
      {children}
    </View>
  );
}

/** A plain list: a column of rows `gap` spacing units apart, announced as a list. */
function PlainList({ children, gap = 0, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'columns'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(ids, LIST_TEST_ID)}
      style={{ flexDirection: 'column', gap: theme.spacing(gap) }}
    >
      {/* A plain list inside a cell lays out its own rows. */}
      <RowsContext.Provider value={null}>{children}</RowsContext.Provider>
    </View>
  );
}

function ListRoot({ columns, ...props }: ListProps): React.JSX.Element {
  return columns === undefined ? <PlainList {...props} /> : <ColumnsList {...props} columns={columns} />;
}

export const List = Object.assign(ListRoot, { Item: ListItem, Cell: ListCell });
