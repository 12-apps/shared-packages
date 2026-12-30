import { describe, expect, it, vi } from 'vitest';

import { brandFillCases, type Painted } from './brand-fill.cases';
import { exactSeen } from './measure';
import { brandAccent } from '../../components/data-display/Avatar/Avatar.metrics';
import { background, contentTheme } from '../../components/layout/Box/box-colors';
import { buttonVariantStyles, getColorFromTheme } from '../../components/form/Button/Button.styles';
import { tabsRootStyles } from '../../components/navigation/Tabs/Tabs.styles';
import { inkOf } from '../../components/typography/Text/Text.ink';
import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { brandPaint } from '../brand-fill';
import { brandRole } from '../brand-role';
import { paletteRole, solidGround, solidOnFill, solidRole } from '../palette-role';
import { darken, getLuminance, lighten } from '../color';
import { worstRatio } from '../hold-contrast';
import { createUiTheme } from '../theme';

type Rule = Record<string, unknown> & { '&:hover'?: Record<string, unknown> };

/** The first rule under `selector`, however deep the styles nest it. */
const ruleAt = (styles: unknown, selector: string): Rule | undefined => {
  if (typeof styles !== 'object' || styles === null) return undefined;
  for (const [key, value] of Object.entries(styles)) {
    const found = key === selector && 'backgroundColor' in (value as object) ? (value as Rule) : ruleAt(value, selector);
    if (found) return found;
  }
  return undefined;
};

brandFillCases('web, after the provider round trip', (ui) => {
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const back = uiThemeFromMui(theme);
  const { primary, secondary, text, background: ground, action, mode } = theme.palette;
  const source = { mode, text, paper: ground.paper, page: ground.default, role: primary, washes: [action.hover, action.selected] };
  const solid = background(back, 'primary', 'solid');
  const button = buttonVariantStyles(theme, 'solid', getColorFromTheme(theme, 'primary'), 'primary') as Rule;
  const pill = ruleAt(tabsRootStyles({ theme, customVariant: 'pills' } as Parameters<typeof tabsRootStyles>[0]), '&.Mui-selected');
  const avatar = brandAccent(theme, 'secondary', secondary);
  return [
    { what: 'mui', fill: primary.main, ink: primary.contrastText, hover: primary.hover, as: 'brand' },
    { what: 'back', fill: back.palette.secondary.main, ink: back.palette.secondary.contrastText, hover: back.palette.secondary.hover, as: 'brand' },
    { what: 'Button', fill: button.backgroundColor, ink: button.color, hover: button['&:hover']?.backgroundColor, as: 'brand' },
    { what: 'Tabs', fill: pill?.backgroundColor, ink: pill?.color, hover: pill?.['&:hover']?.backgroundColor, as: 'brand' },
    { what: 'Avatar', fill: avatar.main, ink: avatar.contrastText, as: 'text' },
    { what: 'Box and Text', fill: solid, ink: inkOf('primary', 'onSolid', { ...source, theme: contentTheme(theme, { bg: 'primary' }, solid) }), as: 'text' },
  ] satisfies Painted[];
});

const PAGE = { palette: { background: { default: '#ffffff', paper: '#ffffff' } } };
/** White reads 3.68 on this invented blue, and black 5.71. */
const MID = '#3b82f6';

describe('the ink on a brand (FUT-8028)', () => {
  it('is the light one from `brand` up, and the dark one where white falls short of it', () => {
    expect(createUiTheme({ palette: { primary: MID } }).palette.primary.contrastText).toBe('rgba(0, 0, 0, 0.87)');
    expect(createUiTheme({ palette: { primary: MID }, contrast: { brand: 3 } }).palette.primary.contrastText).toBe('#fff');
  });

  it('is kept where the host states it, on a fill that stays as typed', () => {
    const { primary } = createUiTheme({ palette: { primary: { main: MID, contrastText: '#ffffff' } } }).palette;
    expect([primary.main, primary.contrastText]).toEqual([MID, '#ffffff']);
    expect(exactSeen('#ffffff', String(primary.hover))).toBeGreaterThanOrEqual(4.5);
  });

  it('is calculated where the host states it as null, which is no ink', () => {
    const seed = { main: '#d8337b', contrastText: null } as unknown as { main: string };
    expect(createUiTheme({ palette: { primary: seed } }).palette.primary).toEqual(createUiTheme({ palette: { primary: { main: seed.main } } }).palette.primary);
  });

  it('is calculated for a seed read on its own ground too', () => {
    const { main, contrastText, declared } = paletteRole({ main: '#e0457b', contrastText: null } as unknown as { main: string }, {}, '#ffffff', '#ffffff', 'host');
    expect([main, contrastText, declared?.inkStated]).toEqual(['#e0457b', 'rgba(0, 0, 0, 0.87)', false]);
  });

  it('stays the one calculated where a host spreads the role and states null over it', () => {
    const ui = createUiTheme({ palette: { primary: MID } });
    const { primary } = ui.palette;
    const nulled = { ...primary, contrastText: null } as unknown as typeof primary;
    const page = ui.palette.background;
    expect(brandPaint(ui, nulled)).toEqual(brandPaint(ui, primary));
    expect(createUiTheme({ palette: { primary: nulled } }).palette.primary).toEqual(primary);
    expect(paletteRole(nulled, {}, page.default, page.paper, 'host')).toMatchObject({ contrastText: primary.contrastText, declared: { inkStated: false } });
  });

  it('is kept too for a word named for the solid fill, on a Box drawn faded', () => {
    const theme = createUiTheme({ palette: { primary: { main: MID, contrastText: '#ffffff' } } });
    const { mode, palette } = theme;
    const faded = contentTheme(theme, { bg: 'primary', opacity: 0.5 }, MID);
    const source = { mode, text: palette.text, paper: '#ffffff', page: '#ffffff', role: palette.primary, theme: faded };
    expect(inkOf('primary', 'onSolid', source)).toBe('#ffffff');
  });

  it('names the solid fill it stands on, held as text: the exact brand, or a signal whose fill moves under its ink', () => {
    const theme = createUiTheme({ palette: { primary: '#d8337b', warning: '#d8337b' }, contrast: { brand: 3 } });
    const { mode, palette } = theme;
    const inkOn = (color: 'primary' | 'warning', ink: 'onFill' | 'onSolid') =>
      inkOf(color, ink, { mode, text: palette.text, paper: '#ffffff', page: '#ffffff', role: palette[color], theme: contentTheme(theme, { bg: color, opacity: 0.5 }, '#d8337b') });
    expect(inkOn('primary', 'onSolid')).toBe('#000');
    expect(inkOn('primary', 'onFill')).toBe('#fff');
    expect(inkOn('warning', 'onSolid')).toBe('#fff');
  });

  it('is kept on a bare MUI theme where it is not the one MUI derives', () => {
    const paint = (contrastText: string) => brandPaint(PAGE, { main: MID, contrastText });
    expect(paint('#fffbe6').ink).toBe('#fffbe6');
    expect(paint('#fff').ink).toBe('rgba(0, 0, 0, 0.87)');
  });

  it('is the light one first at a number under 3 too, where MUI derives the dark one', () => {
    expect(brandPaint({ ...PAGE, contrast: { brand: 2 } }, { main: '#f59e0b', contrastText: 'rgba(0, 0, 0, 0.87)' }).ink).toBe('#fff');
  });

  it('reads the dark one off the theme: the ink the role came with, then the black of the theme, then the full one', () => {
    const night = { palette: { ...PAGE.palette, common: { black: '#1c1917' } } };
    const inkOn = (main: string, contrastText: string) => brandPaint(night, { main, contrastText }).ink;
    expect(inkOn('#f5e663', 'rgba(0, 0, 0, 0.87)')).toBe('rgba(0, 0, 0, 0.87)');
    expect(inkOn('#868686', '#fff')).toBe('#1c1917');
    expect(inkOn('#808080', '#fff')).toBe('#000');
    expect(brandPaint(PAGE, { main: '#868686', contrastText: '#fff' }).ink).toBe('rgba(0, 0, 0, 0.87)');
  });

  it('is still the light one where it reads exactly the number asked', () => {
    const brand = worstRatio('#fff', [MID], 1);
    expect(brandPaint({ ...PAGE, contrast: { brand } }, { main: MID, contrastText: '#fff' }).ink).toBe('#fff');
  });

  it('stands on the `dark` step of a bare MUI role when it is hovered', () => {
    expect(brandPaint(PAGE, { main: '#1d4ed8', contrastText: '#fff', dark: '#5b21b6' }).hover).toBe('#5b21b6');
  });

  it('is asked again at `text` where a word on the fill wants more than a control does', () => {
    const { palette, contrast } = createUiTheme({ palette: { primary: MID }, contrast: { brand: 3 } });
    expect(brandPaint({ palette, contrast }, palette.primary).ink).toBe('#fff');
    expect(brandPaint({ palette, contrast }, palette.primary, 'text').ink).toBe('rgba(0, 0, 0, 0.87)');
  });

  it('keeps the hover the host states where the ink reads on it, and walks its own where it does not', () => {
    const hoverOf = (hover: string) => createUiTheme({ palette: { primary: { main: '#1d4ed8', hover } } }).palette.primary.hover;
    expect(hoverOf('#123a9c')).toBe('#123a9c');
    expect(exactSeen('#fff', String(hoverOf('#e0e7ff')))).toBeGreaterThanOrEqual(4.5);
  });

  it('hovers darker under a dark ink too, where a darker step both reads and is seen', () => {
    const { hover } = brandPaint(PAGE, { main: '#949494', contrastText: '#fff' });
    expect(getLuminance(hover)).toBeLessThan(getLuminance('#949494'));
    expect(exactSeen('rgba(0, 0, 0, 0.87)', hover)).toBeGreaterThanOrEqual(4.5);
  });

  it('does not hover on a `light` the host stated too deep for a dark ink', () => {
    const { ink, hover } = brandPaint(PAGE, { main: MID, contrastText: '#fff', light: '#1e3a8a' });
    expect(exactSeen(ink, hover)).toBeGreaterThanOrEqual(4.5);
  });

  it('leaves a colour it cannot read as it is, under its own ink', () => {
    expect(brandPaint(PAGE, { main: 'var(--brand)', contrastText: '#fff', dark: 'var(--brand-dark)' })).toEqual({ fill: 'var(--brand)', ink: '#fff', hover: 'var(--brand-dark)' });
  });
});

describe('a role the theme resolved is not moved again (FUT-8028)', () => {
  const role = createUiTheme({ palette: { primary: MID } }).palette.primary;
  const theme = { ...PAGE, contrast: { nonText: 7 } };

  it.each([
    ['solidRole', () => solidRole(theme, role)],
    ['solidGround', () => solidGround(theme, role)],
    ['solidOnFill', () => solidOnFill(theme, role, { main: MID, contrastText: '#fff' })],
    ['paletteRole', () => paletteRole(role, { nonText: 7 }, '#ffffff', '#ffffff', 'host')],
  ])('%s keeps its `main` where a fill of its own would sink into the page', (_name, held) => {
    expect(held().main).toBe(MID);
  });

  it('stays exact on the fill of a signal which moved onto its colour', () => {
    const signal = { main: '#f59e0b', contrastText: '#fff' };
    const { main } = solidRole(PAGE, signal);
    expect(main).not.toBe(signal.main);
    expect(solidOnFill(PAGE, createUiTheme({ palette: { primary: main } }).palette.primary, signal).main).toBe(main);
  });

  it('moves again once a host states another `main` over it', () => {
    expect(brandRole(PAGE, { ...role, main: '#0f3d2e' }).main).toBe('#0f3d2e');
    expect(brandRole(PAGE, { ...role, main: '#0f3d2e' }).hover).not.toBe(role.hover);
  });
});

describe('a resolved brand is read off its role (FUT-8028)', () => {
  const contrast = { text: 4.5, brand: 3 };
  const { primary } = createUiTheme({ palette: { primary: MID }, contrast }).palette;
  /** Another page and another black: a calculation would read them. */
  const unread = () => {
    const palette = vi.fn(() => PAGE.palette);
    return { theme: Object.defineProperty({ contrast }, 'palette', { get: palette }) as typeof PAGE & { contrast: typeof contrast }, palette };
  };

  it('nothing is calculated for its fill, its ink and its hover, nor for the role itself', () => {
    const { theme, palette } = unread();
    expect(brandPaint(theme, primary)).toEqual({ fill: primary.main, ink: primary.contrastText, hover: primary.hover });
    expect(brandRole(theme, primary)).toBe(primary);
    expect(solidRole(theme, primary)).toBe(primary);
    expect(palette).not.toHaveBeenCalled();
  });

  it('the MUI theme made of it, and the one read back, carry it resolved', () => {
    const mui = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: MID }, contrast })));
    for (const role of [mui.palette.primary, uiThemeFromMui(mui).palette.primary]) expect(brandRole(unread().theme, role)).toBe(role);
  });

  it.each(['main', 'contrastText', 'light', 'dark', 'hover'] as const)('one whose `%s` a host re-stated is calculated', (key) => {
    const { theme, palette } = unread();
    brandPaint(theme, { ...primary, [key]: '#0f3d2e' });
    expect(palette).toHaveBeenCalled();
  });

  it('it is calculated at any number but the one it was resolved at', () => {
    const { theme, palette } = unread();
    brandPaint(theme, primary, 'text');
    expect(palette).toHaveBeenCalled();
    expect(brandPaint({ ...PAGE, contrast: { brand: 7 } }, primary).ink).toBe('#000');
  });

  it('keeps the pair it was typed in beside the one it paints', () => {
    const typed = { main: MID, contrastText: '#fff' };
    const { contrastText, declared } = brandRole(PAGE, typed);
    expect([contrastText, declared.main, declared.contrastText]).toEqual(['rgba(0, 0, 0, 0.87)', MID, '#fff']);
  });

  it('keeps the hover its host stated when it is asked at another number', () => {
    const { palette } = createUiTheme({ palette: { primary: { main: '#1d4ed8', hover: '#123a9c' } } });
    expect(brandPaint({ ...PAGE, contrast: { brand: 3 } }, palette.primary).hover).toBe('#123a9c');
  });

  it('a see-through one is calculated on the page and the paper it can be drawn on', () => {
    const seen = createUiTheme({ palette: { primary: 'rgba(59, 130, 246, 0.2)' } }).palette.primary;
    const night = { palette: { background: { default: '#000000', paper: '#000000' } } };
    expect([brandPaint(PAGE, seen).ink, brandPaint(night, seen).ink]).toEqual(['rgba(0, 0, 0, 0.87)', '#fff']);
    const both = { palette: { background: { default: '#ffffff', paper: '#5f5f5f' } } };
    expect(brandPaint(both, seen).ink).toBe('#000');
  });

  it.each([
    ['fill', { main: 'rgba(29, 78, 216, 0.9)', contrastText: '#ffffff', dark: '#1e3a8a' }],
    ['hover', { main: '#1d4ed8', contrastText: '#ffffff', dark: 'rgba(30, 58, 138, 0.9)' }],
  ])('a role see-through in its %s alone says no number it was solved at', (_part, role) => {
    const solved = brandRole(PAGE, role);
    expect([solved.main, solved.hover]).toEqual([role.main, role.dark]);
    expect(solved.declared.solvedAt).toBeUndefined();
  });

  it('a held role keeps the `dark` step it was typed with', () => {
    const typed = { main: '#1d4ed8', contrastText: '#ffffff', dark: '#5b21b6' };
    const held = { main: '#1a46c2', contrastText: '#ffffff', dark: '#4c1d95', declared: { ...typed, inkStated: true, to: { main: '#1a46c2', contrastText: '#ffffff', dark: '#4c1d95' } } };
    expect(brandPaint(PAGE, held)).toEqual({ fill: '#1d4ed8', ink: '#ffffff', hover: '#5b21b6' });
  });
});

describe('a host that corrects `main` and keeps the typed one beside it (FUT-8028)', () => {
  it('is painted in the typed colour, and its other readers keep the corrected one', () => {
    const corrected = { main: '#8a7a00', contrastText: '#fff', light: '#f5e663', dark: '#605500', declared: { main: '#f5e663', inkStated: false, to: { main: '#8a7a00' } } };
    const { fill, ink } = brandPaint(PAGE, corrected);
    expect([fill, ink]).toEqual(['#f5e663', 'rgba(0, 0, 0, 0.87)']);
    expect(corrected.main).toBe('#8a7a00');
  });

  it.each([
    ['its own `dark`', '#f5e663', darken('#f5e663', 0.3)],
    ['its own `light` where the ink leaves no darker step', MID, lighten(MID, 0.2)],
  ])('hovers on %s, not on a step of the corrected colour', (_what, typed, hover) => {
    const corrected = { main: '#1a46c2', contrastText: '#fff', light: '#c4b5fd', dark: '#fbcfe8', declared: { main: typed, inkStated: false, to: { main: '#1a46c2' } } };
    expect(brandPaint(PAGE, corrected).hover).toBe(hover);
  });
});
