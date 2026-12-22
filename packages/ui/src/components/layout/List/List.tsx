import MuiBox from '@mui/material/Box/index.js';
import * as React from 'react';

import { LIST_TEST_ID } from './List.base';
import { LIST_BULLET_INDENT } from './List.metrics';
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
 * A plain list: the `<ul>` with no margin, its rows in a column `gap` spacing
 * units apart; no bullets and no indent unless `bullets` asks for them.
 */
function PlainList({ children, gap = 0, bullets = false, 'aria-label': ariaLabel, ...ids }: Omit<ListProps, 'columns'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <MuiBox
      component="ul"
      aria-label={ariaLabel}
      data-testid={resolveTestId(ids, LIST_TEST_ID)}
      sx={{
        margin: 0,
        padding: 0,
        ...(bullets ? { paddingLeft: `${theme.spacing(LIST_BULLET_INDENT)}px` } : {}),
        listStyle: bullets ? 'disc' : 'none',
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

/** `columns` wins over `bullets`: a row in columns draws no disc and no indent. */
function ListRoot({ columns, bullets, ...props }: ListProps): React.JSX.Element {
  return columns === undefined ? <PlainList {...props} bullets={bullets} /> : <ColumnsList {...props} columns={columns} />;
}

export const List = Object.assign(ListRoot, { Item: ListItem, Cell: ListCell });
