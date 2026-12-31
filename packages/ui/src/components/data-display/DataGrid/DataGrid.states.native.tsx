/**
 * The native grid's three PLACEHOLDER states: loading, error and empty, as on
 * the web (`DataGrid.states.tsx`). Each is the grid itself (role `grid`, the
 * grid's test id and name), so a test asking "did the grid mount" gets the same
 * answer in every state, and `data-loading` / `data-error` / `data-empty` say
 * which state it is.
 */
import type React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { webData } from '../../../platform/web-data';
import { ownWords } from '../../../platform/words-around';
import { plainText } from '../../../platform/text-children';
import type { UiTheme } from '../../../tokens/theme';
import { Progress } from '../Progress/Progress.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import { TABLE_INK } from '../Table/Table.ink';
import { callerContent } from '../Table/TableHeld.native';

import { GRID_PLACEHOLDER_HEIGHT } from './DataGrid.metrics';

/** What every placeholder carries: the grid's own name, id and style. */
export interface PlaceholderChrome {
  theme: UiTheme;
  testID: string;
  ariaLabel: string;
  style?: StyleProp<ViewStyle>;
}

const Placeholder: React.FC<
  PlaceholderChrome & { flag: 'loading' | 'error' | 'empty'; children: React.ReactNode }
> = ({ theme, testID, ariaLabel, style, flag, children }) => ownWords(
  <Box
    testID={testID}
    role="grid"
    aria-label={ariaLabel}
    {...webData({ ui: 'datagrid', [flag]: 'true' })}
    align="center"
    justify="center"
    gap={2}
    bg="paper"
    minHeight={GRID_PLACEHOLDER_HEIGHT * theme.density.factor}
    style={style}
  >
    {children}
  </Box>,
);

export const GridLoading: React.FC<PlaceholderChrome> = props => (
  <Placeholder {...props} flag="loading">
    <Progress variant="circular" testID={`${props.testID}-progress`} />
  </Placeholder>
);

export const GridError: React.FC<PlaceholderChrome & { error: React.ReactNode }> = ({ error, ...props }) => {
  const text = plainText(error);
  return (
    <Placeholder {...props} flag="error">
      {text === null ? callerContent(error, props.theme, 'normal') : <Text color="danger">{text}</Text>}
    </Placeholder>
  );
};

export const GridEmpty: React.FC<PlaceholderChrome & { emptyState?: React.ReactNode; emptyText: string }> = ({
  emptyState,
  emptyText,
  ...props
}) => (
  <Placeholder {...props} flag="empty">
    {emptyState ? (
      callerContent(emptyState, props.theme, 'normal')
    ) : (
      <Text color={TABLE_INK.emptyText} align="center">
        {emptyText}
      </Text>
    )}
  </Placeholder>
);
