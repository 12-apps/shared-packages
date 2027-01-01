/** The line the overview table's header and each of its rows are drawn on (FUT-9635). */
import type { JSX } from 'react';
import { Box } from '@12-apps/ui/layout/Box';
import { FIGURES_LINE } from './row-line';

/** The cells one under another, at the line's end. */
const STACKED = { direction: 'column', align: 'end', wrap: false } as const;

/**
 * A line of the table, the header's and a row's alike: what leads it, then its cells in one box that keeps their
 * widths at the line's end. The line is as wide as the card at any depth, so a row's cells sit under the header's;
 * narrower than `wrapsUnder`, the cells go under what leads the line, which then has the whole width (FUT-9635).
 * `stacked` cells stand one under another at the line's end, in the columns' order, in the header and in every row
 * of the table or in none (FUT-9782).
 */
export function TableLine({ wrapsUnder, stacked, lead, cells, dataTestId }: { readonly wrapsUnder: number; readonly stacked: boolean; readonly lead: JSX.Element; readonly cells: readonly JSX.Element[]; readonly dataTestId?: string }): JSX.Element {
  return (
    <Box container="overview-row">
      <Box direction="row" align="center" gap={1} wrap={false} below={{ width: wrapsUnder, container: 'overview-row', wrap: true }} dataTestId={dataTestId}>
        {lead}
        <Box direction="row" gap={1} shrink={0} ml="auto" {...FIGURES_LINE} {...(stacked && STACKED)}>
          {cells}
        </Box>
      </Box>
    </Box>
  );
}
