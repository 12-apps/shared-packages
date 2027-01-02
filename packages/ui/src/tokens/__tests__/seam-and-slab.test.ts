/** The slab under an idle tab's words on a fill, and the line between a panel's paper and what lies around it (FUT-8234). */
import { describe, expect, it } from 'vitest';

import { worstRatio } from '../hold-contrast';
import { groundsUnder } from '../ink-for';
import { maybeOver } from '../role-paint';
import { markBetween, slabUnder } from '../seam-and-slab';
import { createUiTheme } from '../theme';
import { layersHere, markHere, statedWord } from '../words-on-fill';

const WASH = 'rgba(0, 0, 0, 0.04)';
const on = (wash: string, text = 4.5) => ({ ...createUiTheme({ mode: 'light', contrast: { text } }), washes: [wash] });
/** How the muted word reads over `pane`, held there. */
const reads = (theme: ReturnType<typeof on>, pane: string): number => {
  const word = statedWord(theme, theme.palette.text.secondary, [pane]);
  return worstRatio(word, groundsUnder(theme, [...layersHere(theme), pane]), 1);
};

describe('slabUnder', () => {
  it.each(['#808080', '#5e5e5e'])('lays a slab where no shade of the word reads over the wash on %s, and the word reads on it', (ground) => {
    const theme = on(ground, 7);
    const slab = slabUnder(theme, theme.palette.text.secondary, WASH, 0.3);
    expect(reads(theme, WASH)).toBeLessThan(7);
    expect(reads(theme, slab)).toBeGreaterThanOrEqual(7);
  });

  it('keeps the wash on a layer a shade of the word reads over', () => {
    const theme = on('#808080');
    expect(slabUnder(theme, theme.palette.text.secondary, WASH, 0.3)).toBe(WASH);
  });

  it('keeps the wash on the page, whatever the number asked there', () => {
    const theme = createUiTheme({ mode: 'light', contrast: { text: 21 } });
    expect(slabUnder(theme, theme.palette.text.secondary, WASH, 0.3)).toBe(WASH);
  });
});

describe('markBetween', () => {
  it.each(['#dc2626', '#808080', '#1e3a8a', '#555555', '#f2c94c', '#ffffff'])('takes the shade that shows better on the worse side, on %s', (around) => {
    const theme = on(around);
    const role = theme.palette.primary;
    for (const paper of ['#ffffff', '#121212', '#808080']) {
      const worse = (line: string): number => worstRatio(line, [paper, ...groundsUnder(theme, layersHere(theme))], 1);
      const shown = worse(markBetween(theme, role, paper));
      expect(shown, paper).toBeGreaterThanOrEqual(worse(markHere(theme, role)));
      expect(shown, paper).toBeGreaterThanOrEqual(worse(markHere(theme, role, [maybeOver(paper)])));
    }
  });
});
