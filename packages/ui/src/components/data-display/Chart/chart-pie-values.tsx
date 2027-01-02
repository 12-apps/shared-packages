import React from 'react';
import { type PieLabelRenderProps, Text } from 'recharts';

import type { ChartInk } from './Chart.ink';

/** recharts' own text of a slice's value, in the slice's colour held on the card. */
export const sliceValue = (ink: ChartInk) =>
  function SliceValue({ fill, stroke, value, x, y, textAnchor }: PieLabelRenderProps): React.ReactElement {
    return (
      <Text x={x} y={y} textAnchor={textAnchor} stroke={stroke} fill={ink.valueIn(String(fill))} alignmentBaseline="middle" className="recharts-pie-label-text">
        {String(value)}
      </Text>
    );
  };
