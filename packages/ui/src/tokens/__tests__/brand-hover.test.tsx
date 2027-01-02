import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HOVERED, paintsHover } from './brand-hover.cases';
import { exactSeen } from './measure';
import { commandPaperStyles } from '../../components/form/Command/Command.styles';
import { barStyles } from '../../components/form/Menubar/Menubar.styles';
import { buttonRadioSx } from '../../components/form/RadioGroup/RadioGroup.styles';
import { baseStyles, effectStyles, getColorFromTheme } from '../../components/form/Toggle/Toggle.styles';
import { ToggleGroup } from '../../components/form/ToggleGroup/ToggleGroup';
import { cardStyles } from '../../components/layout/Card/Card.styles';
import { paginationStyles } from '../../components/navigation/Pagination/Pagination.styles';
import { tabsRootStyles } from '../../components/navigation/Tabs/Tabs.styles';
import { createTheme, ThemeProvider } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { createUiTheme } from '../theme';

const theme = createTheme({ palette: { primary: HOVERED } });
const menubar = { variant: 'gradient', size: 'md', color: 'primary', glow: false, pulse: false, glass: false, gradient: true, blur: false, transparent: false, elevation: 0 } as const;
const toggled = getColorFromTheme(theme, 'primary');
const card = (of: typeof theme, interactive: boolean) =>
  cardStyles(of, { variant: 'gradient', interactive, glow: false, pulse: false, borderRadius: 'md' }) as Record<string, unknown> & { '&:hover': Record<string, string> };

describe('a solid under the ink of the theme hovers on the fill the theme states for it (FUT-8028)', () => {
  it.each<[string, () => unknown]>([
    ['Pagination default', () => paginationStyles({ theme, customVariant: 'default' })],
    ['Pagination rounded', () => paginationStyles({ theme, customVariant: 'rounded' })],
    ['Tabs pills', () => tabsRootStyles({ theme, customVariant: 'pills' } as Parameters<typeof tabsRootStyles>[0])],
    ['RadioGroup buttons', () => buttonRadioSx(theme, { selected: true, customColor: 'primary' })],
    ['RadioGroup gradient', () => buttonRadioSx(theme, { selected: true, customColor: 'primary', gradient: true })],
    ['Toggle', () => baseStyles(theme, toggled, 'md')],
    ['Toggle gradient', () => effectStyles(theme, toggled, { gradient: true } as Parameters<typeof effectStyles>[2])],
    ['Menubar gradient', () => barStyles(theme, menubar)],
    ['Command gradient', () => commandPaperStyles(theme, { variant: 'gradient', color: 'primary', glow: false, pulse: false })],
    ['Card gradient', () => card(theme, true)['&:hover']],
  ])('%s', (_name, styles) => {
    expect(paintsHover(styles())).toEqual([true, false]);
  });

  it('Pagination dots, which are marks and no fill, hover on a shade that is seen on the page and told from the dot at rest', () => {
    const styles = paginationStyles({ theme, customVariant: 'dots' });
    const dot = 'rgb(11, 94, 231)';
    expect(JSON.stringify(styles)).toContain(`"backgroundColor":"${dot}","transform":"scale(1.4)"`);
    expect(paintsHover(styles)).toEqual([false, false]);
    expect(exactSeen(dot, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(exactSeen(HOVERED.hover, '#ffffff')).toBeLessThan(3);
    // The stated hover held at 3 on the page, `rgb(135, 149, 163)`, is 1.2 away from the dot at rest: nobody sees that change.
    expect(exactSeen(dot, HOVERED.main)).toBeGreaterThanOrEqual(1.5);
    expect(exactSeen('rgb(135, 149, 163)', HOVERED.main)).toBeLessThan(1.5);
  });

  it('a selected RadioGroup button writes in the ink of its fill', () => {
    expect(buttonRadioSx(theme, { selected: true, customColor: 'primary' })).toMatchObject({ backgroundColor: HOVERED.main, color: HOVERED.contrastText });
  });

  it.each([false, true])('ToggleGroup, gradient %s', (gradient) => {
    render(
      <ThemeProvider theme={theme}>
        <ToggleGroup color="primary" gradient={gradient} value="a" options={[{ value: 'a', label: 'A' }]} />
      </ThemeProvider>,
    );
    const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n') + document.head.textContent;
    expect(paintsHover(css)).toEqual([true, false]);
  });
});

describe('a gradient Card runs over two brand colours and writes in one ink (FUT-8028)', () => {
  const stops = (background = ''): string[] => background.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];
  const cardOf = (primary: string | { main: string; contrastText: string }, secondary: string) => {
    const own = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary, secondary } })));
    const { color, background, ...rest } = card(own, true);
    return { color: String(color), rest: stops(String(background)), hover: stops(String(rest['&:hover'].background)) };
  };

  it('takes the ink that reads on both stops, at rest and lifted', () => {
    // Black reads 5.7 on the first, where white misses 4.5; on the second it reads 1.4, and white 14.
    const { color, rest, hover } = cardOf('#3b82f6', '#1e1b4b');
    expect(rest).toEqual(['#3b82f6', '#1e1b4b']);
    expect(color).toBe('#fff');
    for (const fill of [...rest, ...hover]) expect(exactSeen(color, fill), fill).toBeGreaterThanOrEqual(3);
  });

  it('lifts each stop to its own hover where one ink reads on both', () => {
    const own = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: '#1e1b4b', secondary: '#312e81' } })));
    const { primary, secondary } = own.palette;
    expect([primary.contrastText, secondary.contrastText]).toEqual(['#fff', '#fff']);
    expect(stops(card(own, true)['&:hover'].background)).toEqual([primary.hover, secondary.hover]);
    expect(primary.hover).not.toBe(primary.main);
  });

  it('lifts both stops to `dark` on a bare theme, whatever ink each has', () => {
    const bare = createTheme({ palette: { primary: { main: '#fde047', dark: '#facc15', contrastText: '#000000' }, secondary: { main: '#1e1b4b', dark: '#0f0d2b', contrastText: '#ffffff' } } });
    expect(stops(card(bare, true)['&:hover'].background)).toEqual(['#facc15', '#0f0d2b']);
  });

  it('keeps the ink the host stated', () => {
    expect(cardOf({ main: '#3b82f6', contrastText: '#000000' }, '#1e1b4b').color).toBe('#000000');
  });
});
