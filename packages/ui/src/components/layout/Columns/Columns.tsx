import MuiBox from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { COLUMNS_GRID_ALIGN, columnsTemplate } from './Columns.metrics';
import type { ColumnsProps } from './Columns.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/** `useId` returns `:r1:`; a container name has to be a CSS identifier. */
const containerName = (id: string): string => `columns-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

/**
 * The web `Columns`: an `inline-size` container around a grid that is one
 * column until the CONTAINER reaches `from`, then the given fractions. The
 * threshold goes through `rem`, as every design length here does. The box is
 * `width: 100%`: an `inline-size` container has no width of its own content,
 * so in a shrink-to-fit parent (`align-items: center`, a row) it would collapse
 * to 0. The native box stretches (`alignSelf: 'stretch'`) the same way.
 */
export const Columns = React.forwardRef<HTMLDivElement, ColumnsProps>(
  ({ columns, from, gap = 0, align = 'stretch', children, ...testIdProps }, ref) => {
    const theme = useTheme();
    const name = containerName(React.useId());
    return (
      <MuiBox ref={ref} data-testid={resolveTestId(testIdProps)} sx={{ width: '100%', containerType: 'inline-size', containerName: name }}>
        <MuiBox
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: theme.spacing(gap),
            alignItems: COLUMNS_GRID_ALIGN[align],
            [`@container ${name} (min-width: ${rem(theme, from)})`]: { gridTemplateColumns: columnsTemplate(columns) },
          }}
        >
          {children}
        </MuiBox>
      </MuiBox>
    );
  },
);

Columns.displayName = 'Columns';
