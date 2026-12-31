import { describe, expect, it } from 'vitest';

import { type BubbleRequest, bubblePaint } from '../bubble';
import { getContrastRatio } from '../color';
import { paintedOver } from '../hold-contrast';
import { paintedBy } from '../page-around';
import { createUiTheme, type UiTheme } from '../theme';

const GROUNDS: Record<string, BubbleRequest> = {
  inverse: { ground: 'inverse' },
  black: { ground: 'black' },
  white: { ground: 'white' },
  canvas: { ground: 'canvas' },
  paper: { ground: 'paper' },
  'thin glass': { ground: 'glass', paper: 0.1 },
  'thick glass': { ground: 'glass', paper: 0.75 },
};
const THEMES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ mode, text })));
const FILL = '#1a237e';

/** What the words of a bubble read at over `under`, their own opacity counted. */
const readsAt = (theme: UiTheme, request: BubbleRequest, under: string): number => {
  const { ground, ink } = bubblePaint(theme, request);
  const [painted = ''] = paintedOver([ground], [under]);
  const [word = ''] = paintedOver([ink], [painted]);
  return getContrastRatio(word, painted);
};

describe('the words of a hint bubble', () => {
  it.each(THEMES)('read at a declared $text in $mode on every ground, lit by a glow or not', ({ mode, text }) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    for (const [name, request] of Object.entries(GROUNDS)) {
      for (const glow of [undefined, 0.4]) {
        expect(readsAt(theme, { ...request, glow }, theme.palette.background.default), `${name}, glow ${glow}`).toBeGreaterThanOrEqual(text);
      }
    }
  });

  it.each(THEMES)('read at a declared $text in $mode where a glass lets a fill through', ({ mode, text }) => {
    const theme = paintedBy(createUiTheme({ mode, contrast: { text } }), { own: [FILL] });
    expect(readsAt(theme, { ground: 'glass', paper: 0.1 }, FILL)).toBeGreaterThanOrEqual(text);
  });

  it('leave white where the grey ramp of a host is too light for it', () => {
    const theme = createUiTheme({ mode: 'light' });
    const greyed = { ...theme, palette: { ...theme.palette, grey: { ...theme.palette.grey, 900: '#9e9e9e' } } };
    expect(bubblePaint(theme, { ground: 'inverse' }).ink.toLowerCase()).toBe('#fff');
    expect(readsAt(greyed, { ground: 'inverse' }, FILL)).toBeGreaterThanOrEqual(4.5);
  });

  it('keep no hairline and no glow that were not asked for', () => {
    const theme = createUiTheme({ mode: 'light' });
    expect(bubblePaint(theme, { ground: 'white' })).toMatchObject({ edge: undefined, glow: undefined });
    expect(bubblePaint(theme, { ground: 'white', edge: 0.2, glow: 0.4 })).toMatchObject({ edge: 'rgba(0, 0, 0, 0.2)', glow: expect.stringContaining('0.4)') });
  });
});
