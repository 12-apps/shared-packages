/**
 * EVERY FILL THAT PAINTED `dark` UNDER `contrastText` PAINTS `hover` (FUT-8028).
 *
 * Each component is rendered and its emitted CSS read, in the order the
 * cascade reads it: the role's `hover` is a background, and no `dark`
 * background is declared after it (MUI's own base rule may come before).
 * `HELD` states a `hover` no arithmetic would give, so a component that
 * computes its own fill, or paints `dark`, is caught; `PLAIN` is a bare MUI
 * theme with no `hover` at all.
 */
import MuiAvatar from '@mui/material/Avatar/index.js';
import MuiButton from '@mui/material/Button/index.js';
import MuiChip from '@mui/material/Chip/index.js';
import MuiFab from '@mui/material/Fab/index.js';
import MuiPagination from '@mui/material/Pagination/index.js';
import { createTheme, ThemeProvider, type Theme, type ThemeOptions } from '@mui/material/styles/index.js';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { Badge } from '../../components/data-display/Badge/Badge';
import { Chip } from '../../components/data-display/Chip/Chip';
import { Button } from '../../components/form/Button/Button';
import { commandPaperStyles } from '../../components/form/Command/Command.styles';
import { barStyles } from '../../components/form/Menubar/Menubar.styles';
import { RadioGroup } from '../../components/form/RadioGroup/RadioGroup';
import { Toggle } from '../../components/form/Toggle/Toggle';
import { ToggleGroup } from '../../components/form/ToggleGroup/ToggleGroup';
import { Card } from '../../components/layout/Card/Card';
import { Pagination } from '../../components/navigation/Pagination/Pagination';
import { Tabs } from '../../components/navigation/Tabs/Tabs';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { hoverFill, hoverUnderInk } from '../hover-fill';
import { hoverFillOverrides } from '../hover-overrides';
import { createUiTheme } from '../theme';
import { exactSeen } from './measure';

const INK = 'rgba(0, 0, 0, 0.87)';
const ROLE = { main: '#0e9f6e', light: '#3eb28b', dark: '#0a6f4d', contrastText: INK };
const STATED = '#13c489';
const COMPUTED = hoverFill(ROLE);

const held = (hover?: string): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: { ...ROLE, ...(hover ? { hover } : {}) } } })));
const PLAIN = createTheme({ palette: { primary: ROLE } });

/** The CSS of the classes `node` renders under `theme`, in cascade order. */
const cssOf = (theme: Theme, node: ReactElement): string => {
  const { container, unmount } = render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);
  const emitted = [...container.querySelectorAll('[class]')].flatMap((el) => [...el.classList].filter((name) => name.startsWith('css-')));
  const names = new Set(emitted);
  const css = [...document.querySelectorAll('style[data-emotion]')]
    .map((tag) => tag.textContent ?? '')
    .filter((rule) => [...names].some((name) => rule.includes(`.${name}`)));
  unmount();
  return css.join('\n');
};

const FILL = /(?:background(?:-color|-image)?|--variant-containedBg):([^;}]*)/g;
const compact = (value: string): string => value.replace(/\s/g, '').toLowerCase();
/** Every background the CSS declares, in order. */
const fillsIn = (css: string): string[] => [...css.matchAll(FILL)].map((match) => compact(match[1] ?? ''));

const paintsHover = (fills: string[], hover: string): void => {
  const last = (color: string) => fills.map((fill) => fill.includes(compact(color))).lastIndexOf(true);
  expect(last(hover), `${hover} among ${fills.join(' | ')}`).toBeGreaterThanOrEqual(0);
  expect(last(ROLE.dark)).toBeLessThan(last(hover));
  // A gradient is written whole by the component: `dark` is a stop of none, at rest either.
  expect(fills.filter((fill) => fill.includes('gradient') && fill.includes(ROLE.dark))).toEqual([]);
};

const noop = (): void => {};
const OPTIONS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
const TABS = [{ id: 'a', label: 'A', content: 'a' }];

/** The components of this package that wrote `dark` themselves. */
const OWN: Array<[string, () => ReactElement]> = [
  ['solid Button', () => <Button>ok</Button>],
  ['Pagination, default', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} />],
  ['Pagination, rounded', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} variant="rounded" />],
  ['Pagination, dots', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} variant="dots" />],
  ['Tabs, pills', () => <Tabs onChange={noop} closeTabLabel="x" variant="pills" items={TABS} value="a" />],
  ['ToggleGroup', () => <ToggleGroup options={OPTIONS} value="a" />],
  ['ToggleGroup, gradient', () => <ToggleGroup gradient options={OPTIONS} value="a" />],
  ['Toggle', () => <Toggle value="a" selected>a</Toggle>],
  ['Toggle, gradient', () => <Toggle value="a" selected gradient>a</Toggle>],
  ['RadioGroup, buttons', () => <RadioGroup variant="buttons" options={OPTIONS} value="a" />],
  ['RadioGroup, buttons, gradient', () => <RadioGroup variant="buttons" gradient options={OPTIONS} value="a" />],
  ['Badge, gradient', () => <Badge variant="gradient" badgeContent={3}>a</Badge>],
  ['Badge, gradient, shimmer', () => <Badge variant="gradient" shimmer badgeContent={3}>a</Badge>],
  ['Card, gradient', () => <Card variant="gradient" interactive>a</Card>],
];

/** MUI's own, and the Chip that is one: painted by the theme's overrides. */
const MUI: Array<[string, () => ReactElement]> = [
  ['Chip, clickable', () => <Chip label="a" color="primary" onClick={noop} />],
  ['Chip, deletable', () => <Chip label="a" color="primary" deletable onDelete={noop} />],
  ['raw MuiButton', () => <MuiButton variant="contained">a</MuiButton>],
  ['raw MuiFab', () => <MuiFab color="primary">a</MuiFab>],
  ['raw MuiChip, clickable', () => <MuiChip label="a" color="primary" onClick={noop} />],
  ['raw MuiChip, deletable', () => <MuiChip label="a" color="primary" onDelete={noop} />],
  ['Chip, filled, its avatar at rest', () => <Chip label="a" color="primary" avatarSrc="a.png" />],
  ['Chip, outlined, its avatar at rest', () => <Chip label="a" color="primary" variant="outlined" avatarSrc="a.png" />],
  ['Chip, soft, its avatar at rest', () => <Chip label="a" color="primary" variant="soft" avatarSrc="a.png" />],
  ['raw MuiChip, its avatar at rest', () => <MuiChip label="a" color="primary" avatar={<MuiAvatar>AB</MuiAvatar>} />],
  ['raw MuiPagination', () => <MuiPagination count={3} page={1} color="primary" />],
];

describe('the fixture', () => {
  it('is a role whose `dark` fails under its ink and whose `hover` holds', () => {
    expect(exactSeen(INK, ROLE.dark)).toBeLessThan(4.5);
    expect(COMPUTED).not.toBe(ROLE.dark);
    expect(exactSeen(INK, COMPUTED)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each([...OWN, ...MUI])('%s', (_name, node) => {
  it('paints the `hover` the host states', () => paintsHover(fillsIn(cssOf(held(STATED), node())), STATED));
  it('paints the computed one where the host states none', () => paintsHover(fillsIn(cssOf(held(), node())), COMPUTED));
});

describe('under a bare MUI theme, whose roles have no `hover`', () => {
  it.each(OWN)('%s paints the computed fill, never undefined', (_name, node) => {
    const fills = fillsIn(cssOf(PLAIN, node()));
    paintsHover(fills, COMPUTED);
    expect(fills.join(' ')).not.toContain('undefined');
  });

  it.each(MUI)('%s paints it once the host adds `hoverFillOverrides()`', (_name, node) => {
    const theme = createTheme({ palette: { primary: ROLE }, components: hoverFillOverrides() });
    paintsHover(fillsIn(cssOf(theme, node())), COMPUTED);
  });
});

describe('the overrides', () => {
  it.each(['.Mui-selected:hover', '.Mui-selected.Mui-focusVisible'])('end a selected page on `hover` in %s', (state) => {
    const css = cssOf(held(STATED), <MuiPagination count={3} page={1} color="primary" />);
    const own = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((rule) => rule[1]?.trim().endsWith(state));
    expect(fillsIn(own.map((rule) => rule[2]).join(';')).at(-1)).toBe(STATED);
  });

  it('emit nothing for a role whose `dark` holds', () => {
    const fine = { ...ROLE, main: '#1565c0', dark: '#0d47a1', contrastText: '#fff' };
    const ruled = (components: ThemeOptions['components']) =>
      fillsIn(cssOf(createTheme({ palette: { primary: fine }, components }), <MuiFab color="primary">a</MuiFab>));
    expect(ruled(hoverFillOverrides())).toEqual(ruled({}));
  });

  it('leave a role-less colour and an outlined look alone', () => {
    const fills = [
      <MuiFab key="f">a</MuiFab>,
      <MuiButton key="b" variant="outlined">a</MuiButton>,
      <MuiChip key="c" label="a" variant="outlined" color="primary" onClick={noop} />,
      <MuiPagination key="p" count={2} page={1} color="primary" variant="outlined" />,
      // The avatar inside an outlined chip is a fill of its own: its rule is not the chip's.
    ].flatMap((node) => fillsIn(cssOf(held(STATED), node).replace(/[^{}]*avatarColor[^{}]*\{[^}]*\}/g, '')));
    expect(fills.filter((fill) => fill.includes(STATED) && !fill.startsWith('var'))).toEqual([]);
  });
});

describe('the surfaces that write a gradient', () => {
  const theme = held(STATED);

  it('Command and Menubar end on `hover` under the accent ink', () => {
    const command = JSON.stringify(commandPaperStyles(theme, { variant: 'gradient', color: 'primary', glow: false, pulse: false }));
    const bar = JSON.stringify(barStyles(theme, { variant: 'gradient', color: 'primary', gradient: true, size: 'md' } as never));
    for (const css of [command, bar]) {
      expect(css).toContain(`, ${STATED})`);
      expect(css).not.toContain(ROLE.dark);
    }
  });

  it('a lifted Card holds its secondary stop under the ink the card writes in, primary\'s', () => {
    const { secondary } = theme.palette;
    const stop = hoverUnderInk(secondary.main, secondary.dark, INK);
    const fills = fillsIn(cssOf(theme, <Card variant="gradient" interactive>a</Card>));
    expect(fills.some((fill) => fill.includes(compact(`${STATED}, ${stop}`)))).toBe(true);
    expect(exactSeen(INK, stop)).toBeGreaterThanOrEqual(4.5);
  });
});
