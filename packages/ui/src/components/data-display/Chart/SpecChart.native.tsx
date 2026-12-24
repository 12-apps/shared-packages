import * as React from 'react';

import { Chart } from './Chart.native';
import type { ChartDataPoint, ChartProps } from './Chart.types.native';
import type { ChartSemanticColor, ChartSpec } from './ChartSpec.types';
import { specColorToken, specToChartProps } from './spec-kinds.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, type TestIdProps } from '../../../platform/test-id';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { seriesInk } from '../../../tokens/series-ink';

export interface SpecChartProps extends TestIdProps, Pick<ChartProps, 'size' | 'fillHeight' | 'loading' | 'onClick' | 'style'> {
  /** Validated spec: parse untrusted JSON with `parseChartSpec` first. */
  spec: ChartSpec;
  data: ChartDataPoint[];
}

/** The native `SpecChart`: a chart from a JSON spec, in the theme's own colours. */
export function SpecChart({ spec, data, size, fillHeight, loading, onClick, style, ...ids }: SpecChartProps): React.JSX.Element {
  const theme = usePageTheme();
  const chartProps = React.useMemo(() => {
    const resolveColor = (token: ChartSemanticColor | undefined, index: number): string =>
      seriesInk(theme, theme.palette[specColorToken(spec, token, index)]);
    return specToChartProps(spec, data, { resolveColor });
  }, [spec, data, theme]);
  return (
    <Chart
      {...chartProps}
      size={size}
      fillHeight={fillHeight}
      loading={loading}
      onClick={onClick}
      style={style}
      testID={resolveTestId(ids, 'spec-chart')}
    />
  );
}

/** Loading, its `Chart` draws only a spinner, and a rule on `Chart` is not inherited. */
(SpecChart as NoPressRuled<SpecChartProps>).takesNoPressWith = ({ loading, onClick }) => Boolean(loading && onClick);
(SpecChart as InlineLevel).inlineLevel = false;
