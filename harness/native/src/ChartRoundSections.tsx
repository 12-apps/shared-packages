import { Chart, type ChartProps } from '@12-apps/ui/charts';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

import { Section } from './Section';

const DEVICES = [
  { name: 'Desktop', value: 400 },
  { name: 'Mobile', value: 300 },
  { name: 'Tablet', value: 200 },
  { name: 'Other', value: 100 },
];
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
const PAYMENTS = [
  { name: 'Cartão de crédito parcelado', value: 1250.5 },
  { name: 'Dinheiro', value: 310 },
  { name: 'Vale-refeição', value: 95.9 },
];
/** The card the web's numbers in `chart-round.spec.ts` were read at, and the narrowest phone's. */
const BOX = { width: 358 };
const NARROW = { width: 288 };

function Plain(props: ChartProps): React.JSX.Element {
  return (
    <View style={BOX}>
      <Chart animate={false} {...props} />
    </View>
  );
}

/** The types that are not drawn over two straight axes with a line, a bar or an area, and the tooltip. */
export function ChartRoundSection(): React.JSX.Element {
  const [picked, setPicked] = React.useState('');
  return (
    <Section title="Chart: pie, radar and scatter" testID="section-chart-round">
      <Plain type="pie" data={DEVICES} showValues dataTestId="chart-pie" onClick={(row) => setPicked(String(row.name))} />
      <Text dataTestId="chart-round-picked">{picked}</Text>
      <Plain type="radar" data={MONTHS} series={SERIES} dataTestId="chart-radar" />
      <Plain type="scatter" data={MONTHS} series={SERIES} dataTestId="chart-scatter" />
      <View style={NARROW}>
        <Chart
          type="pie"
          data={PAYMENTS}
          innerRadius={70}
          centerLabel={{ label: 'Total', value: 'R$ 1.656,40' }}
          showValues
          valueFormatter={(value) => `R$ ${value.toFixed(2).replace('.', ',')}`}
          dataTestId="chart-donut"
        />
      </View>
    </Section>
  );
}
