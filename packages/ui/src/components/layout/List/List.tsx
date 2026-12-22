import MuiBox from '@mui/material/Box/index.js';
import * as React from 'react';

import { LIST_TEST_ID } from './List.base';
import type { ListItemProps, ListProps } from './List.types';
import { ColumnsItem, ColumnsList, ListCell, rowSx, RowsContext } from './ListColumns';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';

/** A row of the list: an `<li>` that draws nothing of its own but the padding and hairline it is asked for. */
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
    <MuiBox component="li" data-testid={resolveTestId(ids)} sx={rowSx({ py, bordered }, theme)}>
      {children}
    </MuiBox>
  );
}

/**
 * A plain list: the `<ul>` with no bullets, indent or margin, its rows in a
 * column `gap` spacing units apart.
 */
function PlainList({ children, gap = 0, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'columns'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <MuiBox
      component="ul"
      aria-label={ariaLabel}
      data-testid={resolveTestId(ids, LIST_TEST_ID)}
      sx={{
        margin: 0,
        padding: 0,
        listStyle: 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: `${theme.spacing(gap)}px`,
      }}
    >
      {/* A plain list inside a cell lays out its own rows. */}
      <RowsContext.Provider value={null}>{children}</RowsContext.Provider>
    </MuiBox>
  );
}

function ListRoot({ columns, ...props }: ListProps): React.JSX.Element {
  return columns === undefined ? <PlainList {...props} /> : <ColumnsList {...props} columns={columns} />;
}

export const List = Object.assign(ListRoot, { Item: ListItem, Cell: ListCell });
