/** The line the overview table's header and each of its rows are drawn on (FUT-9635). */
import type { JSX } from 'react';
import { Box } from '@12-apps/ui/layout/Box';
import { FIGURES_LINE } from './row-line';

/**
 * A line of the table, the header's and a row's alike: what leads it, then its cells in one box that keeps their
 * widths at the line's end. The line is as wide as the card at any depth, so a row's cells sit under the header's;
 * narrower than `wrapsUnder`, the cells go under what leads the line, which then has the whole width (FUT-9635).
 */
export function TableLine({ wrapsUnder, lead, cells, dataTestId }: { readonly wrapsUnder: number; readonly lead: JSX.Element; readonly cells: readonly JSX.Element[]; readonly dataTestId?: string }): JSX.Element {
  return (
    <Box container="overview-row">
      <Box direction="row" align="center" gap={1} wrap={false} below={{ width: wrapsUnder, container: 'overview-row', wrap: true }} dataTestId={dataTestId}>
        {lead}
        <Box direction="row" gap={1} shrink={0} ml="auto" {...FIGURES_LINE}>
          {cells}
        </Box>
      </Box>
    </Box>
  );
}
