import * as React from 'react';
import { View } from 'react-native';

import { LIST_TEST_ID } from './List.base';
import type { ListItemProps, ListProps } from './List.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** A row of the list: a `View` with `role="listitem"` that draws nothing of its own. */
function ListItem({ children, ...ids }: ListItemProps): React.JSX.Element {
  return (
    <View role="listitem" testID={resolveTestId(ids)}>
      {children}
    </View>
  );
}

/** A plain list: a column of rows `gap` spacing units apart, announced as a list. */
function ListRoot({ children, gap = 0, 'aria-label': ariaLabel, ...ids }: ListProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(ids, LIST_TEST_ID)}
      style={{ flexDirection: 'column', gap: theme.spacing(gap) }}
    >
      {children}
    </View>
  );
}

export const List = Object.assign(ListRoot, { Item: ListItem });
