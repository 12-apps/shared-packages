import * as React from 'react';

import { Chart } from './Chart.native';
import type { ChartDataPoint, ChartProps } from './Chart.types.native';
import type { ChartSemanticColor, ChartSpec } from './ChartSpec.types';
import { specColorToken, specToChartProps } from './spec-kinds.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId, type TestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

export interface SpecChartProps extends TestIdProps, Pick<ChartProps, 'size' | 'fillHeight' | 'loading' | 'onClick' | 'style'> {
  /** Validated spec: parse untrusted JSON with `parseChartSpec` first. */
  spec: ChartSpec;
  data: ChartDataPoint[];
}

/** The native `SpecChart`: a chart from a JSON spec, in the theme's own colours. */
export function SpecChart({ spec, data, size, fillHeight, loading, onClick, style, ...ids }: SpecChartProps): React.JSX.Element {
  const theme = useUiTheme();
  const chartProps = React.useMemo(() => {
    const resolveColor = (token: ChartSemanticColor | undefined, index: number): string =>
      theme.palette[specColorToken(spec, token, index)].main;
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

/** Loading or with no rows its `Chart` has nothing to press, and a rule on `Chart` is not inherited. */
(SpecChart as NoPressRuled<SpecChartProps>).takesNoPressWith = ({ data, loading, onClick }) => Boolean(onClick && (loading || !data?.length));
(SpecChart as InlineLevel).inlineLevel = false;
