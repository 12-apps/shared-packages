import MuiBox from '@mui/material/Box/index.js';
import * as React from 'react';

import { LIST_TEST_ID } from './List.base';
import { LIST_BULLET_INDENT } from './List.metrics';
import type { ListItemProps, ListProps } from './List.types';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';

/** A row of the list: an `<li>` that draws nothing of its own. */
function ListItem({ children, ...ids }: ListItemProps): React.JSX.Element {
  return <li data-testid={resolveTestId(ids)}>{children}</li>;
}

/**
 * A plain list: the `<ul>` with no margin, its rows in a column `gap` spacing
 * units apart; no bullets and no indent unless `bullets` asks for them.
 */
function ListRoot({ children, gap = 0, bullets = false, 'aria-label': ariaLabel, ...ids }: ListProps): React.JSX.Element {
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
      {children}
    </MuiBox>
  );
}

export const List = Object.assign(ListRoot, { Item: ListItem });
