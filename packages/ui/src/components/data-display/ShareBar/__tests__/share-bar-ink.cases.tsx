import { screen } from '@testing-library/react';
import * as React from 'react';

import type { ShareBarBaseProps } from '../ShareBar.base';
import { readsOnGrounds, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';

/** The six fills the component names itself, then two a host brings. */
const SEGMENTS = [undefined, undefined, undefined, undefined, undefined, undefined, '#777777', '#ffe082'].map((color, index) => ({
  key: `p${index}`,
  label: `Part ${index}`,
  value: 10 + index,
  ...(color ? { color } : {}),
}));

const words = (): Word[] =>
  SEGMENTS.flatMap(({ key, label, value }) => [
    [`${key} name`, screen.getByText(label)] as const,
    [`${key} percent`, screen.getByText(label).nextElementSibling!] as const,
    [`${key} figure`, screen.getByText(`R$ ${value}`)] as const,
  ]);
/** A percent written in the bar, on its own segment. */
const onData = (): Word[] => SEGMENTS.map(({ key }) => [`${key} in the bar`, screen.getByTestId(`share-segment-${key}`).querySelector('[data-share-inline]')!]);

/** The list under the bar, and the percents written in it (FUT-8239). The bar must be measured wide enough to write them. */
export function shareBarInkCases({ ShareBar, ...renderer }: Renderer & { ShareBar: React.ComponentType<ShareBarBaseProps> }): void {
  readsOnGrounds('ShareBar', renderer, {
    'the bar and its list': {
      draw: () => <ShareBar segments={SEGMENTS} label="Parts" formatValue={(value) => `R$ ${value}`} dataTestId="share" />,
      words,
      onData,
    },
  });
}
