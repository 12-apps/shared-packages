/** A figure on a fill of the data keeps the theme's own contrast text wherever that reads (FUT-8239). */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { createUiTheme } from '../../../../tokens/theme';
import { barWord } from '../../TimingDiagram/TimingDiagram.ink';
import { figureInk } from '../../../../tokens/ink-among';
import { heatMapToneColors } from '../heat-map-colors';

const SOFT_BLACK = /^rgba\(0, ?0, ?0, ?0\.87\)$/;
const THEMES = { web: createTheme(), native: createUiTheme() };

describe.each(Object.entries(THEMES))('the ink of a figure, %s', (_, theme) => {
  it('keeps the soft black that reads on a strong cell', () => {
    expect(heatMapToneColors('above-strong', theme).color).toMatch(SOFT_BLACK);
  });

  it.each(['#FFC107', '#BDBDBD'])('keeps it on a part of a share bar and on a phase in %s', (fill) => {
    expect(figureInk(theme, fill)).toMatch(SOFT_BLACK);
    expect(barWord(theme, fill)).toMatch(SOFT_BLACK);
  });

  it('keeps white where white reads', () => {
    expect(figureInk(theme, '#1B5E20').toLowerCase()).toMatch(/^#fff(fff)?$/);
  });

  it('takes the soft black, never the hard one, where white has to go', () => {
    expect(figureInk(theme, '#009DB2')).toMatch(SOFT_BLACK);
  });

  it('leaves the soft ink where it misses the number the theme declares', () => {
    expect(figureInk(theme, '#6366F1')).not.toMatch(SOFT_BLACK);
    const strict = { ...theme, contrast: { text: 20 } };
    expect(figureInk(strict, '#FFFFFF')).not.toMatch(SOFT_BLACK);
  });
});
