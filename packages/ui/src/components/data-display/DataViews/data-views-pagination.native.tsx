/**
 * The server-mode pagination under the native grid, as the web's
 * (`data-views-pagination.tsx`): shown only when the table is backend-driven
 * and there is more than one page. A client-mode table draws every matched row
 * at once, so it never shows it (FUT-180).
 */
import type React from 'react';

import type { InlineLevel } from '../../../platform/inline-level';
import { Box } from '../../layout/Box/Box.native';
import { Pagination } from '../../navigation/Pagination/Pagination.native';

import type { DataViewsController } from './use-data-views-state.core';
import { useDataViewsCopy } from './data-views-copy-context';

export function DataViewsPagination<T extends Record<string, unknown>>({
  c,
  testIdPrefix,
}: {
  c: Pick<DataViewsController<T>, 'serverMode' | 'serverPage' | 'serverPageCount' | 'changePage'>;
  testIdPrefix: string;
}): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  if (!c.serverMode || c.serverPageCount <= 1) return null;
  return (
    <Box mt={2} direction="row" justify="center">
      <Pagination
        pageSizeLabel={copy.nav.pageSize}
        page={c.serverPage}
        count={c.serverPageCount}
        onChange={(_event, page) => c.changePage(page)}
        dataTestId={`${testIdPrefix}-pagination`}
      />
    </Box>
  );
}
(DataViewsPagination as InlineLevel).inlineLevel = false;
