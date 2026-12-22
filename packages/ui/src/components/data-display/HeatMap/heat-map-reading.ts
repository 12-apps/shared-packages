/**
 * What one cell draws and what it says, for both renderers: its tone, its
 * figure (the shorter one at the dense step) and the words read after it.
 */
import { EM_DASH } from './heat-map-layout.base';
import { heatMapTone, isAboveTone, type HeatMapFit } from './heat-map-model';
import type { HeatMapBaseProps, HeatMapCell, HeatMapLabels, HeatMapTone } from './HeatMap.base';

export interface HeatMapCellReading {
  tone: HeatMapTone;
  /** On the attention side: drawn bold, so the side is never colour alone. */
  above: boolean;
  /** The figure drawn. */
  drawn: string;
  /** Whether `drawn` is a shorter figure than the one the cell is named with. */
  shortened: boolean;
  /** The words read after the figure: the attention side's, or a no-figure cell's reason. */
  words: string | undefined;
  /** The whole figure and its words. */
  name: string;
  unmeasured: boolean;
}

/** Whether a cell is drawn as unmeasured: no figure, for that reason. */
export function isUnmeasured(cell: HeatMapCell): boolean {
  return cell.value === null && cell.reason === 'unmeasured';
}

/**
 * The words a no-figure cell reads: `empty`'s, or — for a cell whose measure
 * was never taken — `unmeasured`'s, and nothing at all rather than `empty`'s
 * when the host gave none (they would say "no sale" of an hour that sold).
 */
function emptyReason(cell: HeatMapCell, labels: HeatMapLabels): string | undefined {
  return cell.reason === 'unmeasured' ? labels.unmeasured : labels.empty;
}

function wordsAfter(tone: HeatMapTone, cell: HeatMapCell, labels: HeatMapLabels): string | undefined {
  if (isAboveTone(tone)) return labels.above;
  return tone === 'empty' ? emptyReason(cell, labels) : undefined;
}

/** The figure drawn: the host's shorter one at the dense step, else the full text. */
function drawnFigure(
  cell: HeatMapCell,
  text: string,
  fit: HeatMapFit,
  formatValueDense: HeatMapBaseProps['formatValueDense'],
): string {
  return fit.dense && cell.value !== null && formatValueDense ? formatValueDense(cell.value) : text;
}

export function readHeatMapCell(
  cell: HeatMapCell,
  fit: HeatMapFit,
  { scale, labels, formatValue, formatValueDense }: Pick<
    HeatMapBaseProps,
    'scale' | 'labels' | 'formatValue' | 'formatValueDense'
  >,
): HeatMapCellReading {
  const tone = heatMapTone(cell.value, scale);
  const text = cell.value === null ? (labels.emptyValue ?? EM_DASH) : formatValue(cell.value);
  const drawn = drawnFigure(cell, text, fit, formatValueDense);
  const words = wordsAfter(tone, cell, labels);
  return {
    tone,
    above: isAboveTone(tone),
    drawn,
    shortened: drawn !== text,
    words,
    name: [text, words].filter(Boolean).join(' '),
    unmeasured: isUnmeasured(cell),
  };
}

/** A cell's test id, in the DATA's orientation: the same cell whichever way the grid is drawn. */
export function heatMapCellTestId(root: string, transposed: boolean, row: string, column: string): string {
  return transposed ? `${root}-cell-${column}-${row}` : `${root}-cell-${row}-${column}`;
}
