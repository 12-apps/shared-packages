import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme, type UiPaletteSeed } from '../../../../tokens/theme';
import { Card } from '../Card';
import { cardInk, cardSurface } from '../Card.look.native';

afterEach(cleanup);

/** The declarations emotion wrote for the element's own classes, for `suffix` (`''` or `':hover'`). */
const rulesOf = (element: HTMLElement, suffix: string): string => {
  const css = Array.from(document.querySelectorAll('style'), (s) => s.textContent ?? '').join('\n');
  return Array.from(element.classList).flatMap((name) => css.split(`.${name}${suffix}{`).slice(1).map((rest) => rest.split('}')[0])).join(';');
};

/**
 * The gradient card paints the DECLARED seeds under the declared ink, web and
 * native, though the roles beside it moved to hold their labels (FUT-8028).
 */
describe('gradient Card, declared pair', () => {
  const SEEDS: { name: string; primary: UiPaletteSeed | undefined; main: string; ink: string }[] = [
    { name: 'the default seed', primary: undefined, main: '#6366F1', ink: '#fff' },
    { name: 'a translucent seed', primary: 'rgba(21, 101, 192, 0.4)', main: 'rgba(21, 101, 192, 0.4)', ink: '#fff' },
  ];
  it.each(SEEDS)('paints $name as typed at rest, its `dark` hovered', ({ primary, main, ink }) => {
    const ui = createUiTheme({ palette: primary === undefined ? {} : { primary } });
    const theme = createTheme(muiThemeOptionsFrom(ui));
    expect(ui.palette.primary.declared).toEqual({ main, contrastText: ink });
    render(<ThemeProvider theme={theme}><Card variant="gradient" interactive dataTestId="card">Vai</Card></ThemeProvider>);
    const card = screen.getByTestId('card');
    expect(rulesOf(card, '')).toContain(`linear-gradient(135deg, ${main}, #8B5CF6)`);
    expect(rulesOf(card, '')).toContain(`color:${ink}`);
    expect(rulesOf(card, ':hover')).toContain(`linear-gradient(135deg, ${ui.palette.primary.dark}, ${ui.palette.secondary.dark})`);

    const native = cardSurface(ui, 'gradient', true);
    expect(native.surface.backgroundColor).toBe(main);
    expect(native.hover.backgroundColor).toBe(ui.palette.primary.dark);
    expect(cardInk(ui, 'gradient')).toBe(ink);
  });
});
