import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { AmountTarget320, AmountTarget390, EnUs, LongNames, PinnedNarrow, PinnedWide, PricedPtBr, PtBr } from '../TenderSplit.native.stories';

/** The native stories' own check: `stories-render.test.tsx` mounts the web ones. */
const SCENES = [
  ['PtBr', PtBr, 'Falta R$ 444,40'],
  ['PricedPtBr', PricedPtBr, 'R$ 75,20'],
  ['EnUs', EnUs, 'Left $82.00'],
  ['LongNames', LongNames, 'Falta R$ 123.456,78'],
  ['PinnedNarrow', PinnedNarrow, 'Falta R$ 444,40'],
  ['PinnedWide', PinnedWide, 'Falta R$ 444,40'],
  ['AmountTarget320', AmountTarget320, 'Falta R$ 444,40'],
  ['AmountTarget390', AmountTarget390, 'Falta R$ 444,40'],
] as const;

describe('the native tender split stories', () => {
  it.each(SCENES)('%s draws its state', (_name, story, atRest) => {
    const { container } = render((story.render as () => ReactElement)());
    expect((container.textContent ?? '').replace(/\s/gu, ' ')).toContain(atRest);
    expect(screen.getByTestId('tender-split-confirm').getAttribute('aria-disabled')).toBe('true');
  });
});
