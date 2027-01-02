/**
 * A diverging heat map around a target, drawn as a real `<table>`.
 *
 * Table-structured on purpose: every cell is named by its row and column
 * headers, so a screen reader hears "Ter, 15h, 54% acima da meta" rather than a
 * run of percentages, and a script finds a cell by role and name. The sides are
 * never colour alone: an attention cell is also BOLD and carries its side's word
 * (visually hidden in the cell, visible in the legend).
 */
import Box from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import Typography from '@mui/material/Typography/index.js';
import React from 'react';

import { sxRem } from '../../../tokens/relative';
import { useMeasuredWidth } from '../../utility/Overflow/overflow';
import { heatMapToneColors, legendRing } from './heat-map-colors';
import { useHeatMapLayout } from './heat-map-layout';
import { EM_DASH, labelColumnWidth } from './heat-map-layout.base';
import { heatMapGrid, type HeatMapFit } from './heat-map-model';
import { heatMapCellTestId, isUnmeasured, readHeatMapCell } from './heat-map-reading';
import {
  denseLabelSx,
  headerCellSx,
  quiet,
  rowHeaderSx,
  SR_ONLY_SX,
  swatchSx,
  tableSx,
  unmeasuredRingSx,
  valueCellSx,
} from './HeatMap.styles';
import type { HeatMapAxisItem, HeatMapCell, HeatMapLabels, HeatMapProps } from './HeatMap.types';

/**
 * A column's label. At the dense step only every Nth is drawn; the others are
 * still READ (visually hidden), so each column keeps its name for a screen
 * reader and a script.
 */
function ColumnLabel({ label, drawn, dense }: { label: string; drawn: boolean; dense: boolean }): React.JSX.Element {
  if (!drawn) return <Box component="span" sx={SR_ONLY_SX}>{label}</Box>;
  return dense ? <Box component="span" sx={denseLabelSx}>{label}</Box> : <>{label}</>;
}

/** The column headers: every label drawn, or, where they would touch, every Nth. */
function HeaderRow({
  fit,
  columns,
  labelEvery,
}: {
  fit: HeatMapFit;
  columns: readonly HeatMapAxisItem[];
  labelEvery: number;
}): React.JSX.Element {
  return (
    <tr>
      <Box component="td" sx={headerCellSx(fit)} />
      {columns.map((column, index) => (
        <Box component="th" scope="col" key={column.key} sx={headerCellSx(fit)}>
          <ColumnLabel label={column.label} drawn={index % labelEvery === 0} dense={fit.dense} />
        </Box>
      ))}
    </tr>
  );
}

interface ValueCellProps {
  fit: HeatMapFit;
  cell: HeatMapCell | undefined;
  figures: Pick<HeatMapProps, 'scale' | 'labels' | 'formatValue' | 'formatValueDense'>;
  testId: string;
}

/** One figure cell: blank, "—", or the figure on its side's tint. */
function ValueCell({ fit, cell, figures, testId }: ValueCellProps): React.JSX.Element {
  const theme = useTheme();
  const cellSx = valueCellSx(fit, fit.transposed);
  if (!cell) {
    return <Box component="td" sx={cellSx} data-testid={testId} data-tone="blank" />;
  }
  const { tone, above, drawn, shortened, words, name, unmeasured } = readHeatMapCell(cell, fit, figures);
  // A shorter figure is the cell's only text; its full name (the host's
  // figure and the words) is the cell's `aria-label`, so no script reads the
  // figure twice and a screen reader still hears "902% acima da meta".
  return (
    <Box
      component="td"
      aria-label={shortened ? name : undefined}
      sx={{
        ...cellSx,
        ...heatMapToneColors(tone, theme),
        ...(above ? { fontWeight: 'fontWeightBold' } : {}),
        ...(unmeasured ? unmeasuredRingSx : {}),
      }}
      data-testid={testId}
      data-tone={tone}
      {...(unmeasured ? { 'data-reason': 'unmeasured' } : {})}
    >
      {drawn}
      {words && !shortened ? (
        <Box component="span" sx={SR_ONLY_SX}>
          {` ${words}`}
        </Box>
      ) : null}
    </Box>
  );
}

/** The legend: both sides and the "—", each with its own words (never colour alone). */
function Legend({
  labels,
  unmeasured,
  testId,
}: {
  labels: HeatMapLabels;
  /** Whether any drawn cell is unmeasured: its words join the legend only then. */
  unmeasured: boolean;
  testId: string;
}): React.JSX.Element {
  const theme = useTheme();
  const items = [
    { key: 'below', swatch: heatMapToneColors('below', theme), text: labels.below, bold: false },
    { key: 'above', swatch: heatMapToneColors('above', theme), text: labels.above, bold: true },
  ];
  return (
    <Box
      aria-hidden="true"
      data-testid={`${testId}-legend`}
      sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 1 }}
    >
      {items.map((item) => (
        <Box key={item.key} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Box component="span" sx={[swatchSx, { backgroundColor: item.swatch.backgroundColor }]} />
          <Typography
            variant="caption"
            sx={{ color: quiet, fontWeight: item.bold ? 'fontWeightBold' : undefined }}
          >
            {item.text}
          </Typography>
        </Box>
      ))}
      <Typography variant="caption" sx={{ color: quiet }}>
        {`${labels.emptyValue ?? EM_DASH} ${labels.empty}`}
      </Typography>
      {unmeasured && labels.unmeasured ? (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Box
            component="span"
            sx={[
              swatchSx,
              unmeasuredRingSx,
              { outlineOffset: 0, outlineColor: legendRing, backgroundColor: heatMapToneColors('empty', theme).backgroundColor },
            ]}
          />
          <Typography variant="caption" sx={{ color: quiet }} data-testid={`${testId}-legend-unmeasured`}>
            {`${labels.emptyValue ?? EM_DASH} ${labels.unmeasured}`}
          </Typography>
        </Box>
      ) : null}
    </Box>
  );
}

export function HeatMap({
  rows,
  columns,
  cells,
  scale,
  formatValue,
  formatValueDense,
  labels,
  caption,
  transpose = 'auto',
  legend = true,
  className,
  dataTestId = 'heat-map',
}: HeatMapProps): React.JSX.Element {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  // The first measurement is read in a LAYOUT effect, before the browser
  // paints, so the grid never flashes its unmeasured (wide) arrangement for a
  // frame; the observer above keeps it current after that.
  const [firstWidth, setFirstWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    if (ref.current) setFirstWidth(ref.current.getBoundingClientRect().width);
  }, [ref]);
  const { fit, labelEvery } = useHeatMapLayout(
    ref,
    width || firstWidth,
    { rows, columns, cells, labels, formatValue, formatValueDense, transpose },
  );
  const figures = { scale, labels, formatValue, formatValueDense };
  const { transposed, compact, dense } = fit;
  const grid = heatMapGrid(rows, columns, cells, transposed);
  return (
    <Box
      ref={ref}
      className={className}
      data-testid={dataTestId}
      data-transposed={transposed ? 'true' : 'false'}
      data-compact={compact ? 'true' : 'false'}
      data-dense={dense ? 'true' : 'false'}
    >
      <Box component="table" sx={tableSx(dense)} data-testid={`${dataTestId}-table`}>
        {caption ? (
          <Box component="caption" sx={SR_ONLY_SX}>
            {caption}
          </Box>
        ) : null}
        <colgroup>
          <Box component="col" sx={{ width: sxRem(labelColumnWidth(fit)) }} />
        </colgroup>
        <thead>
          <HeaderRow fit={fit} columns={grid.columns} labelEvery={labelEvery} />
        </thead>
        <tbody>
          {grid.rows.map((row) => (
            <tr key={row.key}>
              <Box component="th" scope="row" sx={rowHeaderSx(fit)}>
                {row.label}
              </Box>
              {grid.columns.map((column) => (
                <ValueCell
                  key={column.key}
                  fit={fit}
                  cell={grid.cellAt(row.key, column.key)}
                  figures={figures}
                  testId={heatMapCellTestId(dataTestId, transposed, row.key, column.key)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
      {legend ? <Legend labels={labels} unmeasured={cells.some(isUnmeasured)} testId={dataTestId} /> : null}
    </Box>
  );
}
