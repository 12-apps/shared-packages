import { screen } from '@testing-library/react';
import * as React from 'react';

import { paintsOf } from '../../../../tokens/__tests__/seen-in';
import type { ShareBarBaseProps } from '../ShareBar.base';
import { type Mark, readsOnGrounds, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';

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

/** The fills the component names itself: in the bar over its track, and beside their names in the list, in the same colour. */
const marks = (): Mark[] =>
  SEGMENTS.filter(({ color }) => color === undefined).flatMap(({ key }) => {
    const segment = screen.getByTestId(`share-segment-${key}`);
    const swatch = screen.getByTestId(`share-item-${key}`).firstElementChild!;
    return [[`${key} in the bar`, paintsOf(segment)[0]!, segment.parentElement!] as const, [`${key} in the list`, paintsOf(swatch)[0]!, swatch.parentElement!, segment.parentElement!] as const];
  });

/** The list under the bar, and the percents written in it (FUT-8239). The bar must be measured wide enough to write them. */
export function shareBarInkCases({ ShareBar, ...renderer }: Renderer & { ShareBar: React.ComponentType<ShareBarBaseProps> }): void {
  readsOnGrounds('ShareBar', renderer, {
    'the bar and its list': {
      draw: () => <ShareBar segments={SEGMENTS} label="Parts" formatValue={(value) => `R$ ${value}`} dataTestId="share" />,
      words,
      onData,
      marks,
    },
  });
}
