import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { LIST_TEST_ID } from './List.base';
import { LIST_BULLET_INDENT } from './List.metrics';
import type { ListItemProps, ListProps } from './List.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** Whether the list around a row draws bullets; each list says so for its own rows. */
const BulletsContext = React.createContext(false);

/** The disc in the row's indent, on the baseline of the row's first line; a screen reader skips it. */
function Bullet(): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View aria-hidden style={{ width: theme.spacing(LIST_BULLET_INDENT), alignItems: 'center' }}>
      <Text>•</Text>
    </View>
  );
}

/** A row of the list: a `View` with `role="listitem"` that draws nothing but the list's bullet. */
function ListItem({ children, ...ids }: ListItemProps): React.JSX.Element {
  const bullets = React.useContext(BulletsContext);
  return (
    <View role="listitem" testID={resolveTestId(ids)} style={bullets ? styles.bulleted : null}>
      {bullets ? <Bullet /> : null}
      {bullets ? <View style={styles.content}>{children}</View> : children}
    </View>
  );
}

(ListItem as InlineLevel).inlineLevel = false;

/** A plain list: a column of rows `gap` spacing units apart, announced as a list. */
function ListRoot({ children, gap = 0, bullets = false, 'aria-label': ariaLabel, ...ids }: ListProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(ids, LIST_TEST_ID)}
      style={{ flexDirection: 'column', gap: theme.spacing(gap) }}
    >
      <BulletsContext.Provider value={bullets}>{children}</BulletsContext.Provider>
    </View>
  );
}

(ListRoot as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  bulleted: { flexDirection: 'row', alignItems: 'baseline' },
  content: { flex: 1, minWidth: 0 },
});

export const List = Object.assign(ListRoot, { Item: ListItem });
