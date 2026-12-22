import { Chart, parseChartSpec, SpecChart, type ChartProps } from '@12-apps/ui/charts';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

import { Section } from './Section';

const MONTHS = [
  { name: 'Jan', sales: 4000, revenue: 2400 },
  { name: 'Feb', sales: 3000, revenue: 1398 },
  { name: 'Mar', sales: 2000, revenue: 9800 },
  { name: 'Apr', sales: 2780, revenue: 3908 },
  { name: 'May', sales: 1890, revenue: 4800 },
  { name: 'Jun', sales: 2390, revenue: 3800 },
];
const SERIES = [
  { dataKey: 'sales', name: 'Sales' },
  { dataKey: 'revenue', name: 'Revenue' },
];
const MIXED: ChartProps['series'] = [
  { dataKey: 'sales', name: 'Sales', type: 'bar' },
  { dataKey: 'revenue', name: 'Revenue', type: 'line' },
];
const SPEC = parseChartSpec({
  type: 'bar',
  title: 'Vendas por dia',
  xAxis: { key: 'day' },
  series: [{ key: 'total', label: 'Vendas', color: 'success' }],
});
const DAYS = [
  { day: 'Seg', total: 12 },
  { day: 'Ter', total: null },
  { day: 'Qua', total: 30 },
];
/** The width the web chart's numbers in `chart.spec.ts` were read at. */
const BOX = { width: 390 };

function Plain(props: Omit<ChartProps, 'data'> & { data?: ChartProps['data'] }): React.JSX.Element {
  return (
    <View style={BOX}>
      <Chart data={MONTHS} series={SERIES} animate={false} {...props} />
    </View>
  );
}

export function ChartSection(): React.JSX.Element {
  const [picked, setPicked] = React.useState('');
  return (
    <Section title="Chart" testID="section-chart">
      <Plain type="line" dataTestId="chart-line" />
      <Plain type="bar" stacked dataTestId="chart-stacked" onClick={(point) => setPicked(String(point.name))} />
      <Text dataTestId="chart-picked">{picked}</Text>
      <Plain type="area" dataTestId="chart-area" />
      <Plain type="composed" series={MIXED} dataTestId="chart-composed" />
      <View style={BOX}>
        <SpecChart spec={SPEC} data={DAYS} dataTestId="chart-spec" />
      </View>
    </Section>
  );
}
