/** A role's mark drawn straight on what lies around it: a spinner, a pulse, a ring of focus (FUT-8236). */
import { describe, expect, it } from 'vitest';

import { paintedOver, worstRatio } from '../hold-contrast';
import type { InkTheme } from '../ink-for';
import { onWash, paintedBy } from '../page-around';
import { roleMark } from '../role-paint';
import { createUiTheme } from '../theme';
import { markHere } from '../words-on-fill';

const MODES = ['light', 'dark'] as const;
const LEVELS = [undefined, { text: 7, nonText: 4.5 }] as const;
const FILLS = ['#6366f1', '#1b2a4a', '#fdf3d8', '#777777', '#0288d1'];
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const themes = MODES.flatMap((mode) => LEVELS.map((contrast) => [`${mode} at ${contrast?.nonText ?? 3}`, createUiTheme({ mode, contrast }), contrast?.nonText ?? 3] as const));

describe('markHere', () => {
  it.each(themes)('is the page’s own mark on the page, %s', (_name, theme) => {
    for (const role of ROLES) expect(markHere(theme, theme.palette[role]), role).toBe(roleMark(theme, theme.palette[role]));
  });

  it.each(themes)('reads on every fill a part knows it stands on, %s', (_name, theme, nonText) => {
    for (const fill of FILLS) {
      const inside = paintedBy(theme, { own: [fill] });
      for (const role of ROLES) expect(worstRatio(markHere(inside, theme.palette[role]), [fill], nonText), `${role} on ${fill}`).toBeGreaterThanOrEqual(nonText);
    }
  });

  it.each(themes)('reads on a see-through wash laid on the page, %s', (_name, theme, nonText) => {
    const wash = 'rgba(99, 102, 241, 0.4)';
    const { page = theme.palette.background.paper, paper } = theme.palette.background as { page?: string; paper: string };
    const grounds = paintedOver([wash], [page, paper]);
    for (const role of ROLES) expect(worstRatio(markHere(onWash<InkTheme>(theme, wash), theme.palette[role]), grounds, nonText), role).toBeGreaterThanOrEqual(nonText);
  });

  it('keeps the mark it has on the page where that reads on the fill too', () => {
    const theme = createUiTheme({ mode: 'light' });
    const inside = paintedBy(theme, { own: ['#ffffff'] });
    expect(markHere(inside, theme.palette.primary)).toBe(roleMark(theme, theme.palette.primary));
  });
});

describe('markHere inside a filled Box, for a brand the page cannot show', () => {
  const YELLOW = '#FFD400';
  const theme = createUiTheme({ mode: 'light', palette: { primary: { main: YELLOW } } });

  it('draws the brand as typed where it reads on the fill', () => {
    expect(roleMark(theme, theme.palette.primary)).not.toBe(YELLOW);
    expect(markHere(paintedBy(theme, { own: ['#757575'] }), theme.palette.primary, [])).toBe(YELLOW);
  });

  it('keeps the page’s mark for a part that does not say what it paints', () => {
    expect(markHere(paintedBy(theme, { own: ['#757575'] }), theme.palette.primary)).not.toBe(YELLOW);
  });

  it('keeps the page’s mark under a wash that is no fill', () => {
    const washed = markHere(onWash<InkTheme>(theme, 'rgba(0, 0, 0, 0.04)'), theme.palette.primary, []);
    expect(washed).not.toBe(YELLOW);
  });
});
