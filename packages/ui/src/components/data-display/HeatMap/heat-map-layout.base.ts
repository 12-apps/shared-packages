/**
 * How a heat map is laid out at a width (FUT-4063), for both renderers: the
 * step and orientation, from what the figures take at each step, and how many
 * column labels to draw. A renderer supplies what only it knows: the scale a
 * design px is drawn at, the font's weights and how a text is measured.
 */
import { widestText, type TextMeasure } from './heat-map-measure.base';
import { denseLabelEvery, heatMapFit, type HeatMapFit } from './heat-map-model';
import type { HeatMapBaseProps, HeatMapCell } from './HeatMap.base';
import { HEAT_MAP_METRICS as M } from './HeatMap.metrics';

export const EM_DASH = '—';

/** What a renderer knows about its own drawing. */
export interface HeatMapDrawing {
  /** A design px as it is drawn: the web's rem scale, a device's font scale. */
  scale: (px: number) => number;
  measure: TextMeasure;
  boldWeight: number;
  mediumWeight: number;
}

/** Where the grid is drawn: the width it has, in px (0 until known), and whether the screen is below `md`. */
export interface HeatMapPlace {
  available: number;
  narrow: boolean;
}

export type HeatMapData = Pick<
  HeatMapBaseProps,
  'rows' | 'columns' | 'cells' | 'labels' | 'formatValue' | 'formatValueDense' | 'transpose'
>;

export interface HeatMapLayout {
  fit: HeatMapFit;
  /** Every Nth column label is drawn. */
  labelEvery: number;
}

/** The widths, in px, the figures need at each type step; `dense` is absent without a shorter figure. */
interface FigureWidths {
  regular: number;
  compact: number;
  dense: number | undefined;
}

const UNMEASURED: FigureWidths = { regular: 0, compact: 0, dense: undefined };

/** The widest of `format(value)` over the drawn cells and the empty dash, bold, plus the margin. */
function widestFigure(
  cells: readonly HeatMapCell[],
  dash: string,
  format: (value: number) => string,
  { scale, measure, boldWeight }: HeatMapDrawing,
  fontSize: number,
): number {
  const texts = new Set<string>([dash]);
  for (const cell of cells) if (cell.value !== null) texts.add(format(cell.value));
  return widestText([...texts], measure, scale(fontSize), boldWeight) + scale(M.figureMargin);
}

/**
 * What the figures MEASURE at each step, in the table's own font, bold (an
 * attention cell): a step is only taken where its widest figure fits the cell,
 * so no figure is ever clipped. The dense step exists only when the host gave
 * a shorter figure; without one the grid falls back as it always did.
 */
function figureWidths(data: HeatMapData, drawing: HeatMapDrawing): FigureWidths {
  const { cells, formatValue, formatValueDense } = data;
  const dash = data.labels.emptyValue ?? EM_DASH;
  return {
    regular: widestFigure(cells, dash, formatValue, drawing, M.fontSize),
    compact: widestFigure(cells, dash, formatValue, drawing, M.compactFontSize),
    dense: formatValueDense ? widestFigure(cells, dash, formatValueDense, drawing, M.denseFontSize) : undefined,
  };
}

/**
 * How the grid is drawn: which way round and at which type step. `'auto'`
 * prefers the transposed grid below the theme's `md`; at any width the fit
 * moves to the compact step, then the dense one, and only then to the other
 * way round, before it would clip a figure.
 */
function fitOf(data: HeatMapData, { available, narrow }: HeatMapPlace, drawing: HeatMapDrawing): HeatMapFit {
  const { scale } = drawing;
  // Nothing is measured until there is a width: the fit keeps its preference then.
  const figures = available > 0 ? figureWidths(data, drawing) : UNMEASURED;
  const { transpose } = data;
  const fixed = transpose === true || transpose === false;
  return heatMapFit(
    available,
    data.rows.length,
    data.columns.length,
    {
      labelPx: scale(M.labelColumn),
      labelTransposedPx: scale(M.labelColumnTransposed),
      spacingPx: scale(M.gap),
      minCellPx: Math.max(scale(M.minCell), figures.regular),
      compactMinCellPx: Math.max(scale(M.compactMinCell), figures.compact),
      denseLabelPx: scale(M.denseLabelColumn),
      denseSpacingPx: scale(M.denseGap),
      denseMinCellPx: figures.dense,
    },
    fixed ? transpose : narrow,
    fixed,
  );
}

/** The step, the orientation and how many column labels to draw (all, while they fit a column's pitch). */
export function heatMapLayout(data: HeatMapData, place: HeatMapPlace, drawing: HeatMapDrawing): HeatMapLayout {
  const { scale, measure, mediumWeight } = drawing;
  const fit = fitOf(data, place, drawing);
  if (!fit.dense) return { fit, labelEvery: 1 };
  const labels = data.columns.map((column) => column.label);
  return {
    fit,
    labelEvery: denseLabelEvery(place.available, data.columns.length, {
      labelPx: scale(M.denseLabelColumn),
      spacingPx: scale(M.denseGap),
      labelTextPx: widestText(labels, measure, scale(M.denseFontSize), mediumWeight),
      gapPx: scale(M.denseLabelGap),
    }),
  };
}

/** The row-label column's width at a step, in design px. */
export function labelColumnWidth({ transposed, dense }: HeatMapFit): number {
  if (dense) return M.denseLabelColumn;
  return transposed ? M.labelColumnTransposed : M.labelColumn;
}
