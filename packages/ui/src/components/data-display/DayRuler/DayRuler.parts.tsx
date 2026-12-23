import Box from '@mui/material/Box/index.js';
import type * as React from 'react';
import { useRef } from 'react';

import { ScheduleNameCell } from '../ScheduleGrid/ScheduleNameCell';
import type { RulerAbilities, RulerScale } from './DayRuler.keyboard';
import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import { useTextFit } from './useTextFits';
import { formatHour, percentOf, ticksOf, type BlockTextFit } from './day-ruler-model';
import { breakShare, drawnBars, fallbackFit, hasContent, shortcutsOf, spanOf, type DrawnBar } from './day-ruler-view';
import {
  actionsSx,
  actualLabelSx,
  actualSx,
  axisSx,
  blockSx,
  breakSx,
  coverageCellSx,
  coverageLabelSx,
  coverageSx,
  handleSx,
  lineSx,
  nowSx,
  rowSx,
  trackSx,
  whoSx,
} from './DayRuler.styles';
import type { DayRulerBlock, DayRulerRow, RulerHour } from './DayRuler.types';
import type { RulerDrag, RulerDragApi } from './useRulerDrag';

export { hasContent } from './day-ruler-view';

/** What every row of one ruler shares. */
export interface RowContext {
  scale: RulerScale;
  now?: RulerHour;
  can: RulerAbilities;
  drag: RulerDrag | null;
  dragApi: RulerDragApi;
  onBlockClick?: (blockId: string) => void;
  onKeyCreate: (row: DayRulerRow) => void;
  onBlockKey: (event: React.KeyboardEvent, block: DayRulerBlock) => void;
  createLabel: (row: string) => string;
  testId: string;
}

function Handle({ side, onPointerDown, testId }: { side: 'l' | 'r'; onPointerDown: (event: React.PointerEvent<HTMLElement>) => void; testId: string }) {
  return <Box component="span" aria-hidden sx={handleSx(side)} data-testid={testId} onPointerDown={onPointerDown} />;
}

interface BlockProps {
  row: DayRulerRow;
  bar: DrawnBar;
  ctx: RowContext;
  testId: string;
}

/** The block's break as a hatched band, when it falls inside the block as drawn. */
function BreakBand({ block, at, testId }: { block: DayRulerBlock; at: Pick<DrawnBar, 'start' | 'end'>; testId: string }): React.JSX.Element | null {
  const gap = breakShare(block, at.start, at.end);
  if (!gap) return null;
  return <Box component="span" aria-hidden sx={breakSx(gap)} data-dr-break="" data-testid={testId} />;
}

/**
 * What the bar's fit puts on it: `data-fit` for the styles, and — while the bar
 * shows less than its full text — that full text as its name, so the name still
 * says all of it.
 */
function fitProps(fit: BlockTextFit, text: string): { 'aria-label'?: string; 'data-fit'?: BlockTextFit } {
  return fit === 'full' ? {} : { 'aria-label': text, 'data-fit': fit };
}

function RulerBlock({ row, bar, ctx, testId }: BlockProps): React.JSX.Element {
  const { block, span, hit, text } = bar;
  const { can, dragApi, scale } = ctx;
  const movable = can.move && Boolean(block.movable);
  const resizable = can.resize && Boolean(block.resizable);
  const ref = useRef<HTMLButtonElement | null>(null);
  const short = block.shortLabel ?? text;
  const fit = useTextFit(ref, text, short, fallbackFit(block, scale));
  const press = (mode: 'move' | 'start' | 'end') => (event: React.PointerEvent<HTMLElement>) =>
    dragApi.startBlock(event, row.id, block, mode);
  return (
    <Box
      component="button"
      type="button"
      sx={blockSx(block.tone, span, { selected: Boolean(block.selected), movable, hit })}
      title={block.title ?? block.label}
      {...fitProps(fit, text)}
      aria-keyshortcuts={shortcutsOf(movable, resizable)}
      aria-current={block.selected ? 'true' : undefined}
      ref={ref}
      data-tone={block.tone}
      data-testid={testId}
      onPointerDown={movable ? press('move') : undefined}
      onClick={() => {
        if (!dragApi.takeClick()) ctx.onBlockClick?.(block.id);
      }}
      onKeyDown={(event: React.KeyboardEvent) => ctx.onBlockKey(event, block)}
    >
      <BreakBand block={block} at={bar} testId={`${ctx.testId}-break-${block.id}`} />
      {resizable ? <Handle side="l" onPointerDown={press('start')} testId={`${ctx.testId}-handle-l-${block.id}`} /> : null}
      <span data-dr-text="full" title={text}>
        {text}
      </span>
      <span data-dr-text="short" title={text}>
        {short}
      </span>
      {resizable ? <Handle side="r" onPointerDown={press('end')} testId={`${ctx.testId}-handle-r-${block.id}`} /> : null}
    </Box>
  );
}

/** A row's blocks, and the one a create drag is drawing, with its live hours. */
function Blocks({ row, ctx }: { row: DayRulerRow; ctx: RowContext }): React.JSX.Element {
  const { bars, preview } = drawnBars(row, ctx.drag, ctx.scale);
  return (
    <>
      {bars.map((bar) => (
        <RulerBlock key={bar.block.id} row={row} bar={bar} ctx={ctx} testId={`${ctx.testId}-block-${bar.block.id}`} />
      ))}
      {preview ? <RulerBlock row={row} bar={preview} ctx={ctx} testId={`${ctx.testId}-preview`} /> : null}
    </>
  );
}

/** The real shift under the blocks, and its label at its start. */
function Actual({ row, ctx }: { row: DayRulerRow; ctx: RowContext }): React.JSX.Element | null {
  const { actual } = row;
  if (!actual) return null;
  return (
    <>
      <Box sx={actualSx(spanOf(actual.start, actual.end, ctx.scale))} data-testid={`${ctx.testId}-actual-${row.id}`} />
      {row.actualLabel ? (
        <Box component="span" sx={actualLabelSx(percentOf(actual.start, ctx.scale.from, ctx.scale.to))}>
          {row.actualLabel}
        </Box>
      ) : null}
    </>
  );
}

/** A row's track: the actual bar, the now line under its blocks (or the one being dragged, live). */
function Track({ row, ctx }: { row: DayRulerRow; ctx: RowContext }): React.JSX.Element {
  const { scale, now, can, dragApi } = ctx;
  const showNow = now !== undefined && now >= scale.from && now <= scale.to;
  return (
    <Box
      sx={trackSx({ hours: scale.to - scale.from, tickHours: scale.tickHours, interactive: can.create })}
      data-dr-track=""
      data-testid={`${ctx.testId}-track-${row.id}`}
      role={can.create ? 'group' : undefined}
      tabIndex={can.create ? 0 : undefined}
      aria-label={can.create ? ctx.createLabel(row.label) : undefined}
      onPointerDown={can.create ? (event: React.PointerEvent<HTMLElement>) => dragApi.startCreate(event, row.id) : undefined}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (!can.create || event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        ctx.onKeyCreate(row);
      }}
    >
      <Actual row={row} ctx={ctx} />
      {/* Before the blocks, so it paints under them and never through a label. */}
      {showNow ? <Box sx={nowSx(percentOf(now, scale.from, scale.to))} data-testid={`${ctx.testId}-now`} /> : null}
      <Blocks row={row} ctx={ctx} />
    </Box>
  );
}

/**
 * One person: name, meta and chips, the row's actions under them · the track.
 * The actions live in the name's column, never a column of their own: a
 * column reserved for one row's "Iniciar agora" left every other row a blank
 * band, and a per-row one would have cut the hours out of line (FUT-3831).
 */
export function RulerRow({ row, ctx }: { row: DayRulerRow; ctx: RowContext }): React.JSX.Element {
  const hasActions = hasContent(row.actions);
  return (
    <Box sx={rowSx} data-testid={`${ctx.testId}-row-${row.id}`} role="listitem">
      <ScheduleNameCell row={row} sx={whoSx} sizes={{ name: M.name, meta: M.meta, chipsTop: 0.75 }} />
      <Track row={row} ctx={ctx} />
      {hasActions ? (
        <Box sx={actionsSx} data-testid={`${ctx.testId}-actions-${row.id}`}>
          {row.actions}
        </Box>
      ) : null}
    </Box>
  );
}

/** "Na escala, por hora": a count per hour above the axis. */
export function Coverage(props: { coverage: readonly number[]; label?: string; scale: RulerScale; testId: string }): React.JSX.Element {
  const { coverage, label, scale, testId } = props;
  const hours = scale.to - scale.from;
  return (
    <Box sx={lineSx} data-testid={`${testId}-coverage`}>
      <Box component="span" sx={coverageLabelSx}>
        {label}
      </Box>
      <Box sx={coverageSx(hours)}>
        {Array.from({ length: hours }, (_, index) => {
          const count = coverage[index] ?? 0;
          return (
            <Box key={index} component="span" sx={coverageCellSx(count)} title={`${formatHour(scale.from + index)} · ${count}`}>
              {count > 0 ? count : ''}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/** The hour labels under the coverage row. */
export function Axis({ scale, testId }: { scale: RulerScale; testId: string }): React.JSX.Element {
  return (
    <Box sx={lineSx} data-testid={`${testId}-axis`} aria-hidden>
      <span />
      <Box sx={axisSx}>
        {ticksOf(scale.from, scale.to, scale.tickHours).map((h) => (
          <span key={h} style={{ left: `${percentOf(h, scale.from, scale.to)}%` }}>
            {formatHour(h)}
          </span>
        ))}
      </Box>
    </Box>
  );
}
