import * as React from 'react';
import { Text, View } from 'react-native';

import { useHeatMapLayout } from './heat-map-layout.native';
import { labelColumnWidth } from './heat-map-layout.base';
import { heatMapGrid } from './heat-map-model';
import { heatMapCellTestId, isUnmeasured } from './heat-map-reading';
import { ColumnHeader, Legend, ValueCell } from './HeatMap.parts.native';
import { gapOf, rowLabelStyle } from './HeatMap.styles.native';
import type { HeatMapProps } from './HeatMap.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The native `HeatMap`: the web's table as rows of equal columns, at the same
 * step and the same way round for the same width. It measures itself with
 * `onLayout`, never scrolls sideways, and each cell is named by its row, its
 * column, its whole figure and its side's words: "Ter, 15h, 54% acima da meta".
 */
export function HeatMap({
  rows,
  columns,
  cells,
  scale: sides,
  formatValue,
  formatValueDense,
  labels,
  caption,
  transpose = 'auto',
  legend = true,
  ...testIdProps
}: HeatMapProps): React.JSX.Element {
  const theme = useUiTheme();
  const captionId = React.useId();
  const testId = resolveTestId(testIdProps) ?? 'heat-map';
  const { measureProps, width } = useMeasure();
  const { fit, labelEvery, scale } = useHeatMapLayout(width, {
    rows,
    columns,
    cells,
    labels,
    formatValue,
    formatValueDense,
    transpose,
  });
  const grid = heatMapGrid(rows, columns, cells, fit.transposed);
  const draw = { fit, scale };
  const figures = { scale: sides, labels, formatValue, formatValueDense };
  const gap = scale(gapOf(fit));
  const labelWidth = labelColumnWidth(fit);
  const row = { flexDirection: 'row', alignItems: 'center', gap } as const;
  return (
    <View
      {...measureProps}
      testID={testId}
      {...webData({
        transposed: String(fit.transposed),
        compact: String(fit.compact),
        dense: String(fit.dense),
      })}
    >
      {caption ? <VisuallyHidden nativeID={captionId}>{caption}</VisuallyHidden> : null}
      <View
        role="table"
        aria-labelledby={caption ? captionId : undefined}
        testID={`${testId}-table`}
        style={{ padding: gap, gap }}
      >
        {/* A browser spaces a table's head from its body by a second gap. */}
        <View role="row" testID={`${testId}-header`} style={[row, { marginBottom: gap }]}>
          <View role="cell" style={{ width: scale(labelWidth) }} />
          {grid.columns.map((column, index) => (
            <ColumnHeader key={column.key} label={column.label} drawn={index % labelEvery === 0} draw={draw} />
          ))}
        </View>
        {grid.rows.map((line) => (
          <View key={line.key} role="row" style={row}>
            <Text role="rowheader" aria-label={line.label} numberOfLines={1} style={rowLabelStyle(theme, fit, scale, labelWidth)}>
              {line.label}
            </Text>
            {grid.columns.map((column) => (
              <ValueCell
                key={column.key}
                cell={grid.cellAt(line.key, column.key)}
                place={(fit.transposed ? [column, line] : [line, column]).map((item) => item.label).join(', ')}
                figures={figures}
                draw={draw}
                testId={heatMapCellTestId(testId, fit.transposed, line.key, column.key)}
              />
            ))}
          </View>
        ))}
      </View>
      {legend ? <Legend labels={labels} unmeasured={cells.some(isUnmeasured)} scale={scale} testId={testId} /> : null}
    </View>
  );
}

(HeatMap as InlineLevel).inlineLevel = false;
