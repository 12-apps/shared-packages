import Box from '@mui/material/Box/index.js';
import type * as React from 'react';

import { SR_ONLY_SX } from '../ScheduleGrid/ScheduleGrid.styles';
import type { RulerScale } from './DayRuler.keyboard';
import { coverageLabelSx, coverageSx, lineSx } from './DayRuler.styles';
import { footerCellSx, footerNoteSx, trendSx } from './DayRuler.footer.styles';
import type { DayRulerFooterCell, DayRulerFooterRow } from './DayRuler.types';
import { hourWords, markedWords, trendPoints, trendWords, type FooterContext } from './day-ruler-view';

export { trendPoints } from './day-ruler-view';

function FooterCells({ cells, ctx }: { cells: readonly DayRulerFooterCell[]; ctx: FooterContext }): React.JSX.Element {
  return (
    <Box sx={coverageSx(ctx.hours)}>
      {Array.from({ length: ctx.hours }, (_, index) => {
        const cell = cells[index] ?? { text: '' };
        const hour = ctx.from + index;
        return (
          <Box
            key={index}
            component="span"
            sx={footerCellSx(Boolean(cell.marked))}
            title={cell.marked ? markedWords(cell, hour, ctx.marked) : (cell.title ?? hourWords(hour, cell.text))}
            data-marked={cell.marked ? '' : undefined}
          >
            {/* A marked hour is said in words too, not only by its outline and a tooltip touch never shows. */}
            {cell.marked ? (
              <>
                <span aria-hidden>{cell.text}</span>
                <Box component="span" sx={SR_ONLY_SX}>
                  {markedWords(cell, hour, ctx.marked)}
                </Box>
              </>
            ) : (
              cell.text
            )}
          </Box>
        );
      })}
    </Box>
  );
}

function FooterFigures({ row, ctx }: { row: DayRulerFooterRow; ctx: FooterContext }): React.JSX.Element {
  if (row.trend) {
    return (
      <Box component="span" sx={{ display: 'block', minWidth: 0 }}>
        <Box component="svg" viewBox="0 0 100 40" preserveAspectRatio="none" sx={trendSx} aria-hidden>
          <polyline fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" points={trendPoints(row.trend, ctx.hours)} />
        </Box>
        <Box component="span" sx={SR_ONLY_SX}>
          {trendWords(row.trend, ctx)}
        </Box>
      </Box>
    );
  }
  if (row.note !== undefined) {
    return (
      <Box component="span" sx={footerNoteSx(Boolean(row.marked))} data-marked={row.marked ? '' : undefined}>
        {row.note}
      </Box>
    );
  }
  return <FooterCells cells={row.cells ?? []} ctx={ctx} />;
}

/**
 * A group's lines under its rows (FUT-3882): counts per hour, a trend, or a
 * sentence, on the tracks' columns. `marked` is `labels.footerMarked`.
 */
export function GroupFooter(props: { rows: readonly DayRulerFooterRow[]; scale: RulerScale; testId: string; marked: string }): React.JSX.Element {
  const { rows, scale, testId } = props;
  const ctx: FooterContext = { hours: scale.to - scale.from, from: scale.from, marked: props.marked };
  return (
    <>
      {rows.map((row) => (
        <Box key={row.id} sx={lineSx} data-testid={`${testId}-footer-${row.id}`}>
          <Box component="span" sx={coverageLabelSx}>
            {row.label}
          </Box>
          <FooterFigures row={row} ctx={ctx} />
        </Box>
      ))}
    </>
  );
}
