import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import * as stories from '../TenderSplit.native.stories';

/** The native stories' own check: `stories-render.test.tsx` mounts the web ones. */
const { default: _meta, ...scenes } = stories;

/** What each story shows at rest, and nowhere else. */
const RESTS: Record<keyof typeof scenes, string> = {
  PtBr: 'Falta R$ 444,40',
  PricedPtBr: 'R$ 75,20',
  EnUs: 'Left $82.00',
  LongNames: 'Falta R$ 123.456,78',
  PinnedNarrow: 'Falta R$ 444,40',
  PinnedWide: 'Falta R$ 444,40',
};

describe('the native tender split stories', () => {
  it.each(Object.entries(scenes))('%s draws its state', (name, story) => {
    const { container } = render((story.render as () => ReactElement)());
    const shown = (container.textContent ?? '').replace(/\s/gu, ' ');
    expect(shown).toContain(RESTS[name as keyof typeof scenes]);
    expect(screen.getByTestId('tender-split-confirm').getAttribute('aria-disabled')).toBe('true');
  });
});
