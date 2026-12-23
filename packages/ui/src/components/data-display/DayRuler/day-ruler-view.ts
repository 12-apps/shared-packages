import type * as React from 'react';
import { Fragment, isValidElement } from 'react';

import type { RulerAbilities, RulerScale } from './DayRuler.keyboard';
import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import type { RulerDrag, RulerHandlers } from './day-ruler-drag';
import { formatHour, formatRange, hitBoundsOf, percentOf, type BlockTextFit, type TrackSpan } from './day-ruler-model';
import type { DayRulerBlock, DayRulerFooterCell, DayRulerProps, DayRulerRow, RulerHour } from './DayRuler.types';

/**
 * WHAT THE RULER DRAWS, before anything draws it: both renderers read the same
 * rows, bars, words and strengths from here.
 */

export const spanOf = (start: RulerHour, end: RulerHour, scale: RulerScale): TrackSpan => {
  const at = percentOf(start, scale.from, scale.to);
  return { at, share: Math.max(0, percentOf(end, scale.from, scale.to) - at) };
};

/** The keys a block answers to, for `aria-keyshortcuts`. */
export function shortcutsOf(movable: boolean, resizable: boolean): string | undefined {
  const keys = [
    movable ? 'Alt+ArrowLeft Alt+ArrowRight' : '',
    resizable ? 'Shift+ArrowLeft Shift+ArrowRight Shift+Alt+ArrowLeft Shift+Alt+ArrowRight' : '',
  ];
  return keys.filter(Boolean).join(' ') || undefined;
}

/**
 * The block's break, where it falls inside the block as drawn: it moves with a
 * dragged block (same offset from its start) and is cut to the block's ends.
 */
export function breakShare(block: DayRulerBlock, start: RulerHour, end: RulerHour): TrackSpan | null {
  const span = block.breakSpan;
  const length = end - start;
  if (!span || !(length > 0)) return null;
  const shift = Math.abs(length - (block.end - block.start)) < 1e-6 ? start - block.start : 0;
  const a = Math.max(start, span.start + shift);
  const b = Math.min(end, span.end + shift);
  if (!(b > a)) return null;
  return { at: ((a - start) / length) * 100, share: ((b - a) / length) * 100 };
}

/** Where nothing can be measured, a block shorter than the prototype's 30% of the ruler says its start. */
export function fallbackFit(block: DayRulerBlock, scale: RulerScale): BlockTextFit {
  return (block.end - block.start) / (scale.to - scale.from) >= M.narrowShare ? 'full' : 'short';
}

/** Where a create drag's preview is drawn: at least one snap long. */
function previewSpan(drag: RulerDrag, scale: RulerScale): TrackSpan {
  return spanOf(drag.start, Math.max(drag.end, drag.start + scale.snap), scale);
}

/**
 * Whether a node draws anything: nothing, a boolean, an empty string, an empty
 * array and an empty fragment do not — the actions slot (and its 8px above)
 * is rendered only for content.
 */
export function hasContent(node: React.ReactNode): boolean {
  if (node === null || node === undefined || typeof node === 'boolean' || node === '') return false;
  if (Array.isArray(node)) return node.some((child) => hasContent(child as React.ReactNode));
  if (isValidElement<{ children?: React.ReactNode }>(node) && node.type === Fragment) return hasContent(node.props.children);
  return true;
}

/** The rows, grouped under a heading each time `row.group` changes. */
export function grouped(rows: readonly DayRulerRow[]): { title?: string; rows: DayRulerRow[] }[] {
  const out: { title?: string; rows: DayRulerRow[] }[] = [];
  for (const row of rows) {
    const last = out[out.length - 1];
    if (last && last.title === row.group) last.rows.push(row);
    else out.push({ title: row.group, rows: [row] });
  }
  return out;
}

export function scaleOf(props: DayRulerProps): RulerScale {
  return {
    from: props.from ?? 6,
    to: props.to ?? 26,
    snap: (props.snapMinutes ?? 15) / 60,
    createHours: props.createHours ?? 4,
    tickHours: props.tickHours ?? 4,
  };
}

export function abilitiesOf(props: DayRulerProps): RulerAbilities {
  const open = !props.readOnly && !props.loading;
  return { create: open && Boolean(props.onCreate), move: open && Boolean(props.onMove), resize: open && Boolean(props.onResize) };
}

/** What a drag reports to: nothing where the gesture is not allowed now, or the host shows its error instead. */
export function reportersOf(props: DayRulerProps): RulerHandlers {
  const can = abilitiesOf(props);
  const when = <Handler>(allowed: boolean, handler: Handler): Handler | undefined => (allowed && !props.error ? handler : undefined);
  return { onCreate: when(can.create, props.onCreate), onMove: when(can.move, props.onMove), onResize: when(can.resize, props.onResize) };
}

/** Whether what a drag holds is still on the ruler: its bar, or the row a new one is drawn on. */
export function standsOn(rows: readonly DayRulerRow[], { rowId, blockId }: RulerDrag): boolean {
  if (blockId === undefined) return rows.some(({ id }) => id === rowId);
  return rows.some(({ blocks }) => blocks.some(({ id }) => id === blockId));
}

/** The points of a trend over the hours' centres, in a 100 × 40 box: the highest value near the top, `null` breaks nothing (it is skipped). */
export function trendPoints(values: readonly (number | null)[], hours: number): string {
  const present = values.slice(0, hours).filter((value): value is number => value !== null);
  const max = Math.max(0, ...present);
  return values
    .slice(0, hours)
    .flatMap((value, index) => {
      if (value === null) return [];
      const x = ((index + 0.5) * 100) / hours;
      const y = max > 0 ? 38 - (value / max) * 34 : 38;
      return [`${x.toFixed(2)},${y.toFixed(2)}`];
    })
    .join(' ');
}

/** One hour's default words: "20:00 · 4"; just the hour when it says nothing. */
export const hourWords = (hour: RulerHour, text: string): string => (text ? `${formatHour(hour)} · ${text}` : formatHour(hour));

/** What a reader hears for a marked hour: the host's `title`, else the hour, its count and that it is short. */
export function markedWords(cell: DayRulerFooterCell, hour: RulerHour, marked: string): string {
  return cell.title ?? `${hourWords(hour, cell.text)} · ${marked}`;
}

export interface FooterContext {
  hours: number;
  from: RulerHour;
  /** `labels.footerMarked`. */
  marked: string;
}

/** A trend's figures in words, for the reader the drawn line does not reach: "11:00 4 · 12:00 6". */
export function trendWords(values: readonly (number | null)[], ctx: FooterContext): string {
  return values
    .slice(0, ctx.hours)
    .flatMap((value, index) => (value === null ? [] : [`${formatHour(ctx.from + index)} ${Math.round(value * 10) / 10}`]))
    .join(' · ');
}

/**
 * How strongly a staffed hour is filled: the prototype's tonal success step, deeper with each
 * person on the escala (0.18 + 0.09 per person, at most 0.85). An empty hour has none.
 */
export function coverageStrength(count: number): number {
  if (count <= 0) return 0;
  return Math.min(0.85, 0.18 + count * 0.09);
}

/** One bar of a row as it is drawn now: where a drag has it, with its live hours, or where it is. */
export interface DrawnBar {
  block: DayRulerBlock;
  start: RulerHour;
  end: RulerHour;
  span: TrackSpan;
  /** How far its hit band may reach, in % of the track (the midpoints to its neighbours). */
  hit: { lo: number; hi: number };
  text: string;
}

/** The id of the bar a create drag is drawing. */
export const PREVIEW_ID = '\u0000new';

/** A row's bars, and the one a create drag is drawing on it. */
export function drawnBars(row: DayRulerRow, drag: RulerDrag | null, scale: RulerScale): { bars: DrawnBar[]; preview: DrawnBar | null } {
  const mine = drag && drag.rowId === row.id ? drag : null;
  const drawn = row.blocks.map((block) => {
    const live = mine?.blockId === block.id ? mine : null;
    const { start, end } = live ?? block;
    return { block, start, end, span: spanOf(start, end, scale), text: live?.moved ? formatRange(start, end) : block.label };
  });
  if (mine?.mode === 'create') {
    const { start, end } = mine;
    const text = formatRange(start, end);
    drawn.push({ block: { id: PREVIEW_ID, start, end, label: text, tone: 'plan' }, start, end, span: previewSpan(mine, scale), text });
  }
  // Every bar drawn on the row, the create's preview included, bounds its neighbours' hit bands.
  const hits = hitBoundsOf(drawn.map(({ span }) => span));
  const bars = drawn.map((bar, index) => ({ ...bar, hit: hits[index]! }));
  const preview = mine?.mode === 'create' ? bars.pop()! : null;
  return { bars, preview };
}
