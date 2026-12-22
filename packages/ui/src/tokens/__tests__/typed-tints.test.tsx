/**
 * NO WASH READS LOWER BECAUSE THE SOLID FILL MOVED (FUT-8028).
 *
 * A theme moves a brand fill so that its label reads on it. A wash of that fill has no label
 * of its own, so it is painted from the brand as the host typed it, at rest, hovered and pressed.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Chip } from '../../components/data-display/Chip/Chip';
import { Button } from '../../components/form/Button/Button';
import { RadioGroup } from '../../components/form/RadioGroup/RadioGroup';
import { SettingsSectionChips } from '../../components/layout/SettingsLayout/SettingsSectionChips';
import { Breadcrumbs } from '../../components/navigation/Breadcrumbs/Breadcrumbs';
import { Tabs } from '../../components/navigation/Tabs/Tabs';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend } from '../color';
import { rgbaValues } from '../hold-contrast';
import { softSignal } from '../surfaces';
import { createUiTheme } from '../theme';

const themeAt = (mode: 'light' | 'dark'): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 }, palette: { primary: '#0E9F6E', warning: '#D97706' } })));

const OPTIONS = [{ value: 'a', label: 'Mesa', description: 'No salão' }, { value: 'b', label: 'Balcão', description: 'Para levar' }];
const PARTS: [string, ReactElement][] = [
  ['Button ghost', <Button variant="ghost">Ver</Button>],
  ['Button text', <Button variant="text">Ver</Button>],
  ['Chip soft', <Chip label="Novo" variant="soft" color="primary" onClick={() => undefined} />],
  ['Breadcrumbs', <Breadcrumbs copy={{ showMore: 'Mostrar mais', moreItems: 'Mais itens' }} items={[{ label: 'Início', href: '#' }, { label: 'Pedidos' }]} />],
  ['Tabs pills', <Tabs closeTabLabel="Fechar" variant="pills" value="a" onChange={() => undefined} items={[{ id: 'a', label: 'Um', content: null }, { id: 'b', label: 'Dois', content: null }]} />],
  ['RadioGroup rows', <RadioGroup variant="rows" value="" options={OPTIONS} />],
  ['RadioGroup segments', <RadioGroup variant="segments" value="" options={OPTIONS} />],
  ['Settings strip', <SettingsSectionChips items={[{ id: 'a', label: 'Marca', href: '#' }, { id: 'b', label: 'Horários', href: '#', status: 'attention' }]} activeItemId="a" ariaLabel="Seções" linkComponent="a" testIdPrefix="s" />],
];

const rgb = (colour: string): string => rgbaValues(colour).slice(0, 3).join();
/** The CSS rules of the classes in the document: Emotion keeps those of every earlier render too. */
const rules = (): string[] => {
  const classes = Array.from(document.querySelectorAll('[class]')).flatMap((node) => Array.from(node.classList));
  return Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText))
    .filter((css) => classes.some((name) => css.includes(`.${name}`)));
};
/** Every see-through colour painted as a ground, as `r,g,b`. MUI's own hover on the radio control lies under no text. */
const washes = (): string[] =>
  rules()
    .filter((css) => !css.includes('MuiRadio-root:hover'))
    .flatMap((css) => css.match(/background(?:-color|-image)?:[^;}]+/gu) ?? [])
    .flatMap((ground) => ground.match(/rgba\([^)]+\)/gu) ?? [])
    .map(rgb);

describe.each(['light', 'dark'] as const)('a wash is painted from the brand as typed, %s', (mode) => {
  afterEach(cleanup);
  it.each(PARTS)('%s', (_name, part) => {
    const theme = themeAt(mode);
    const { main, declared } = theme.palette.primary as unknown as { main: string; declared: { main: string } };
    expect(rgb(main)).not.toBe(rgb(declared.main));
    render(<ThemeProvider theme={theme}>{part}</ThemeProvider>);
    expect(washes()).toContain(rgb(declared.main));
    expect(washes()).not.toContain(rgb(main));
  });
});

it.each(['light', 'dark'] as const)('the ground of a Settings entry that needs attention is mixed from the warning as typed, %s', (mode) => {
  const { palette } = themeAt(mode);
  const { main, declared } = palette.warning as unknown as { main: string; declared: { main: string } };
  expect(main).not.toBe(declared.main);
  expect(softSignal({ palette } as Theme, 'warning')).toBe(softSignal({ palette: { ...palette, warning: { ...palette.warning, main: declared.main, declared: undefined } } } as unknown as Theme, 'warning'));
});

/** A tooltip bubble is not a ground the theme knows, so the label on it must not pay for a hair's miss on the page. */
describe.each([['light', '#000000', 1.067], ['dark', '#ffffff', 1.27]] as const)('the hover ink of a see-through outline Button, %s', (mode, bubble, before) => {
  afterEach(cleanup);
  it('reads on a bubble of the other mode as it did before', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: 'rgba(21, 101, 192, 0.6)' } })));
    render(<ThemeProvider theme={theme}><Button variant="outline">Ver</Button></ThemeProvider>);
    const hover = rules().find((css) => /MuiButton-root:hover .*; color: /u.test(css)) ?? '';
    const [, wash = '', ink = ''] = /background-color: (rgba[^;]+); color: (rgba[^;]+);/u.exec(hover) ?? [];
    const ground = blend(bubble, wash, rgbaValues(wash)[3] ?? 1);
    expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(before);
    expect(exactSeen(ink, blend(theme.palette.background.paper, wash, rgbaValues(wash)[3] ?? 1))).toBeGreaterThanOrEqual(4.5);
  });
});
