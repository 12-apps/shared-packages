import { screen } from '@testing-library/react';
import * as React from 'react';

import { describeFramedEdges, type FramedParts } from './framed-edges.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs/Breadcrumbs.native';
import { Card } from '../Card.native';

describeFramedEdges({
  Provider: UiProvider as FramedParts['Provider'],
  Card: Card as unknown as FramedParts['Card'],
  parts: [
    {
      name: 'a glass breadcrumb bar',
      draw: <Breadcrumbs copy={{ showMore: 'c', moreItems: 'd' }} variant="glass" items={[{ label: 'a' }, { label: 'b' }]} />,
      find: () => screen.getByTestId('breadcrumbs'),
      read: (element) => {
        const { borderTopColor, backgroundColor } = getComputedStyle(element);
        return { edge: borderTopColor, fill: backgroundColor };
      },
      typed: { light: () => 'rgba(0, 0, 0, 0.1)', dark: () => 'rgba(255, 255, 255, 0.1)' },
    },
  ],
});
