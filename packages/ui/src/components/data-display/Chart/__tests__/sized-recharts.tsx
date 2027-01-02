import * as React from 'react';
import type * as Recharts from 'recharts';

/** recharts where nothing is laid out: the chart is given the box a browser would measure. */
export const sized = (actual: typeof Recharts): typeof Recharts =>
  ({
    ...actual,
    ResponsiveContainer: (props: Recharts.ResponsiveContainerProps) => <actual.ResponsiveContainer {...props} width={500} height={400} />,
    // A pie writes its values, and a bar has a height, once the entrance is over, which waits for frames even at no duration.
    Pie: (props: Recharts.PieProps) => <actual.Pie {...props} isAnimationActive={false} />,
    Bar: (props: Recharts.BarProps) => <actual.Bar {...props} isAnimationActive={false} />,
  }) as unknown as typeof Recharts;
