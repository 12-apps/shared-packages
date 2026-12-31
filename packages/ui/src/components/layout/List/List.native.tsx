import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { LIST_TEST_ID } from './List.base';
import { LIST_BULLET_INDENT } from './List.metrics';
import type { ListItemProps, ListProps } from './List.types.native';
import { rowLook } from './ListColumns.metrics';
import { ColumnsItem, ColumnsList, ListCell, RowsContext } from './ListColumns.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ownWords } from '../../../platform/words-around';

/** Whether the list around a row draws bullets; each list says so for its own rows. */
const BulletsContext = React.createContext(false);

/** The disc in the row's indent, on the baseline of the row's first line; a screen reader skips it. */
function Bullet(): React.JSX.Element {
  const theme = useUiTheme();
  return ownWords(
    <View aria-hidden style={{ width: theme.spacing(LIST_BULLET_INDENT), alignItems: 'center' }}>
      <Text>•</Text>
    </View>
  );
}

/** A row of the list: a `View` with `role="listitem"` that draws nothing but the list's bullet and the padding and hairline it is asked for. */
function ListItem({ children, py, bordered, ...ids }: ListItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const rows = React.useContext(RowsContext);
  const bullets = React.useContext(BulletsContext);
  if (rows !== null) {
    return (
      <ColumnsItem {...ids} py={py} bordered={bordered} rows={rows}>
        {children}
      </ColumnsItem>
    );
  }
  return (
    <View role="listitem" testID={resolveTestId(ids)} style={[rowLook({ py, bordered }, theme), bullets ? styles.bulleted : null]}>
      {bullets ? <Bullet /> : null}
      {bullets ? <View style={styles.content}>{children}</View> : children}
    </View>
  );
}

(ListItem as InlineLevel).inlineLevel = false;

/** A plain list: a column of rows `gap` spacing units apart, announced as a list. */
function PlainList({ children, gap = 0, bullets = false, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'columns'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(ids, LIST_TEST_ID)}
      style={{ flexDirection: 'column', gap: theme.spacing(gap) }}
    >
      {/* A plain list inside a cell lays out its own rows. */}
      <RowsContext.Provider value={null}>
        <BulletsContext.Provider value={bullets}>{children}</BulletsContext.Provider>
      </RowsContext.Provider>
    </View>
  );
}

/** `columns` wins over `bullets`: a row in columns draws no disc and no indent. */
function ListRoot({ columns, bullets, ...props }: ListProps): React.JSX.Element {
  return columns === undefined ? <PlainList {...props} bullets={bullets} /> : <ColumnsList {...props} columns={columns} />;
}

(ListRoot as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  bulleted: { flexDirection: 'row', alignItems: 'baseline' },
  content: { flex: 1, minWidth: 0 },
});

export const List = Object.assign(ListRoot, { Item: ListItem, Cell: ListCell });
