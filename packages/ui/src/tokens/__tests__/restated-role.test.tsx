/**
 * A ROLE A HOST SPREADS AND STATES AGAIN (FUT-8028): `{ ...palette.secondary, main }` carries along
 * everything the theme had calculated for the old `main`. Nothing of it may reach the new one.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Button } from '../../components/form/Button';
import { Box } from '../../components/layout/Box';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { blend, darken } from '../color';
import { declaredPair, hoverOf, tintOf, tintStep } from '../declared-role';
import { solidRole } from '../palette-role';
import { createUiTheme } from '../theme';

afterEach(cleanup);

const PANE = 'rgb(46, 46, 46)';
/** A brand the light theme moves: its `main` is no longer the one typed. */
const page = createUiTheme({ palette: { secondary: '#A7F3D0' } });
const { secondary } = page.palette;
const restated = { ...secondary, main: PANE };

describe('a calculated role spread with a new `main`', () => {
  it('starts from a role the theme moved', () => {
    expect(secondary.main).not.toBe('#A7F3D0');
    expect([tintOf(secondary), hoverOf(secondary)]).toEqual(['#A7F3D0', secondary.hover]);
  });

  it('tints from the new colour, and lets go of the hover of the old one', () => {
    expect([tintOf(restated), declaredPair(restated).main, hoverOf(restated)]).toEqual([PANE, PANE, undefined]);
    expect(hoverOf({ ...restated, hover: '#111' })).toBe('#111');
    expect(tintStep({ ...secondary, dark: '#123456' }, 'dark')).toBe('#123456');
  });

  it('is a solid of the new colour, under an ink that reads on it at rest and hovered', () => {
    const { main, hover, contrastText } = solidRole(page, restated);
    expect(main).toBe(PANE);
    for (const fill of [main, hover]) expect(exactSeen(contrastText, fill)).toBeGreaterThanOrEqual(page.contrast.text);
  });

  it('paints the solid Button and the Box of a role in the new colour', () => {
    const web = createTheme(muiThemeOptionsFrom(page));
    const host = { ...web, palette: { ...web.palette, secondary: { ...web.palette.secondary, main: PANE } } };
    expect(uiThemeFromMui(host).palette.secondary.main).toBe(PANE);
    render(
      <ThemeProvider theme={host}>
        <Button color="secondary">Ler</Button>
        <Box bg="secondary" data-testid="box" />
      </ThemeProvider>,
    );
    const button = window.getComputedStyle(screen.getByRole('button'));
    expect([button.backgroundColor, window.getComputedStyle(screen.getByTestId('box')).backgroundColor]).toEqual([PANE, PANE]);
    expect(exactSeen(button.color, PANE)).toBeGreaterThanOrEqual(page.contrast.text);
  });

  it('keeps the calculated steps of a role stated again whole, as one it never saw', () => {
    const own = { main: '#1565C0', light: '#4383CC', dark: darken('#1565C0', 0.3), contrastText: '#fff' };
    expect(tintOf({ ...secondary, ...own })).toBe(own.main);
    expect(exactSeen(solidRole(page, { ...secondary, ...own }).contrastText, blend(own.main, '#000', 0))).toBeGreaterThanOrEqual(page.contrast.text);
  });
});
