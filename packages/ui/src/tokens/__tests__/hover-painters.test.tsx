/**
 * EVERY FILL THAT PAINTED `dark` UNDER `contrastText` PAINTS `hover` (FUT-8028).
 *
 * Each component is rendered and its emitted CSS read, in the order the
 * cascade reads it: the role's `hover` is a background, and no `dark`
 * background is declared after it (MUI's own base rule may come before).
 * `HELD` states a `hover` no arithmetic would give, so a component that
 * computes its own fill, or paints `dark`, is caught; `PLAIN` is a bare MUI
 * theme with no `hover` at all.
 *
 * Each row names the RULES that paint it, by the end of their selector, and
 * every one is read on its own: a Chip's avatar paints the same colour as its
 * hover, so "some rule says it" stays green with the hover rule gone.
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
import { Stepper } from '../../components/data-display/Stepper/Stepper';
import { Button } from '../../components/form/Button/Button';
import { commandPaperStyles } from '../../components/form/Command/Command.styles';
import { barStyles } from '../../components/form/Menubar/Menubar.styles';
import { RadioGroup } from '../../components/form/RadioGroup/RadioGroup';
import { Toggle } from '../../components/form/Toggle/Toggle';
import { ToggleGroup } from '../../components/form/ToggleGroup/ToggleGroup';
import { ScrollArea } from '../../components/layout/ScrollArea/ScrollArea';
import { Pagination } from '../../components/navigation/Pagination/Pagination';
import { Tabs } from '../../components/navigation/Tabs/Tabs';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { themeOnGrounds } from '../../provider/PageTheme';
import { resolveContrast } from '../contrast';
import { hoverFillOverrides } from '../hover-overrides';
import { onGrounds, solidRole } from '../palette-role';
import { heldSolid } from '../pair';
import { createUiTheme } from '../theme';
import { exactSeen } from './measure';

const INK = 'rgba(0, 0, 0, 0.87)';
const ROLE = { main: '#0e9f6e', light: '#3eb28b', dark: '#0a6f4d', contrastText: INK };
const STATED = '#0fa571';
const COMPUTED = heldSolid(ROLE, ['#fff'], resolveContrast()).hover;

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

/** The class emotion gave the element itself: a fill painted at rest. */
const REST = '';
/** What the last rule ending in `state` paints; `REST` is the bare class. Each name of a selector list counts. */
const paintedIn = (css: string, state: string): string | undefined => {
  const ends = (name: string): boolean => (state === REST ? /^\.css-[\w-]+$/.test(name) : name.endsWith(state));
  const own = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((rule) => (rule[1] ?? '').split(',').some((name) => ends(name.trim())));
  return own.flatMap((rule) => fillsIn(rule[2] ?? '')).at(-1);
};

// jsdom has none, and ScrollArea observes its viewport.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

type Row = [name: string, node: () => ReactElement, states: string[]];

/** Every rule the row names paints `hover`, and nothing paints `dark` after it. */
const paintsEach = (css: string, states: string[], hover: string): void => {
  paintsHover(fillsIn(css), hover);
  for (const state of states) expect(paintedIn(css, state), state || 'at rest').toContain(compact(hover));
};

const noop = (): void => {};
const OPTIONS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
const ONE = OPTIONS.slice(0, 1);
const STEPS = [{ id: 'a', label: 'A' }];
const TABS = [{ id: 'a', label: 'A', content: 'a' }];

/** The package's own rule: MUI's item paints a page of no colour `transparent`, from a weaker selector. */
const PAGE = ['.MuiPaginationItem-root.Mui-selected:hover'];

/** The components of this package that wrote `dark` themselves. */
const OWN: Row[] = [
  ['solid Button', () => <Button>ok</Button>, [':hover']],
  ['Pagination, default', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} />, PAGE],
  ['Pagination, rounded', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} variant="rounded" />, PAGE],
  ['Pagination, dots', () => <Pagination onChange={noop} pageSizeLabel="n" count={3} page={1} variant="dots" />, PAGE],
  ['Tabs, pills', () => <Tabs onChange={noop} closeTabLabel="x" variant="pills" items={TABS} value="a" />, ['.MuiTab-root.Mui-selected:hover']],
  ['ToggleGroup', () => <ToggleGroup options={OPTIONS} value="a" />, ['.Mui-selected:hover']],
  ['ToggleGroup, gradient', () => <ToggleGroup gradient options={OPTIONS} value="a" />, ['.Mui-selected', '.Mui-selected:hover']],
  ['Toggle', () => <Toggle value="a" selected>a</Toggle>, ['.Mui-selected:hover']],
  ['Toggle, gradient', () => <Toggle value="a" selected gradient>a</Toggle>, ['.Mui-selected']],
  ['RadioGroup, buttons', () => <RadioGroup variant="buttons" options={ONE} value="a" />, [':hover']],
  ['RadioGroup, buttons, gradient', () => <RadioGroup variant="buttons" gradient options={ONE} value="a" />, [REST, ':hover']],
  ['Badge, gradient', () => <Badge variant="gradient" badgeContent={3}>a</Badge>, ['.MuiBadge-badge']],
  ['Badge, gradient, shimmer', () => <Badge variant="gradient" shimmer badgeContent={3}>a</Badge>, ['.MuiBadge-badge']],
  ['Stepper, the current step', () => <Stepper variant="non-linear" steps={STEPS} activeId="a" />, [':hover']],
  ['Stepper, a done step', () => <Stepper variant="non-linear" steps={STEPS} activeId="b" completed={new Set(['a'])} />, [':hover']],
  ['ScrollArea, back to top', () => <ScrollArea regionLabel="List" scrollToTopButton scrollToTopLabel="Top">a</ScrollArea>, [':hover']],
];

const CHIP = ['.MuiChip-clickable:hover', '.MuiChip-clickable.Mui-focusVisible', '.MuiChip-deletable.Mui-focusVisible'];
const AVATAR = ['.MuiChip-avatarColorPrimary'];

/** MUI's own, and the Chip that is one: painted by the theme's overrides. */
const MUI: Row[] = [
  ['Chip, clickable', () => <Chip label="a" color="primary" onClick={noop} />, CHIP],
  ['Chip, deletable', () => <Chip label="a" color="primary" deletable onDelete={noop} />, CHIP],
  ['raw MuiButton', () => <MuiButton variant="contained">a</MuiButton>, [':hover']],
  ['raw MuiFab', () => <MuiFab color="primary">a</MuiFab>, [':hover']],
  ['raw MuiChip, clickable', () => <MuiChip label="a" color="primary" onClick={noop} />, CHIP],
  ['raw MuiChip, deletable', () => <MuiChip label="a" color="primary" onDelete={noop} />, CHIP],
  ['Chip, filled, its avatar at rest', () => <Chip label="a" color="primary" avatarSrc="a.png" />, AVATAR],
  ['Chip, outlined, its avatar at rest', () => <Chip label="a" color="primary" variant="outlined" avatarSrc="a.png" />, AVATAR],
  ['Chip, soft, its avatar at rest', () => <Chip label="a" color="primary" variant="soft" avatarSrc="a.png" />, AVATAR],
  ['raw MuiChip, its avatar at rest', () => <MuiChip label="a" color="primary" avatar={<MuiAvatar>AB</MuiAvatar>} />, AVATAR],
  ['raw MuiPagination', () => <MuiPagination count={3} page={1} color="primary" />, ['.Mui-selected:hover', '.Mui-selected.Mui-focusVisible']],
];

describe('the fixture', () => {
  it('is a role whose `dark` fails under its ink and whose `hover` holds', () => {
    expect(exactSeen(INK, ROLE.dark)).toBeLessThan(4.5);
    expect(COMPUTED).not.toBe(ROLE.dark);
    expect(exactSeen(INK, COMPUTED)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each([...OWN, ...MUI])('%s', (_name, node, states) => {
  it('paints the `hover` the host states', () => paintsEach(cssOf(held(STATED), node()), states, STATED));
  it('paints the computed one where the host states none', () => paintsEach(cssOf(held(), node()), states, COMPUTED));
});

describe('under a bare MUI theme, whose roles have no `hover`', () => {
  // No override here, so what the component paints is its own rule.
  it.each(OWN)('%s paints the computed fill, never undefined', (_name, node, states) => {
    const css = cssOf(PLAIN, node());
    paintsEach(css, states, COMPUTED);
    expect(fillsIn(css).join(' ')).not.toContain('undefined');
  });

  it.each(MUI)('%s paints it once the host adds `hoverFillOverrides()`', (_name, node, states) => {
    const theme = createTheme({ palette: { primary: ROLE }, components: hoverFillOverrides() });
    paintsEach(cssOf(theme, node()), states, COMPUTED);
  });
});

const ROLES = ['primary', 'secondary', 'error', 'warning', 'info', 'success'] as const;
type RoleName = (typeof ROLES)[number];
const EVERY_ROLE = Object.fromEntries(ROLES.map((name) => [name, ROLE]));

/** One element per selector of the overrides. MUI states an ink only with the fills it paints itself. */
const SELECTORS: Array<[name: string, node: (color: RoleName) => ReactElement, painted: readonly RoleName[]]> = [
  ['MuiButton contained', (color) => <MuiButton variant="contained" color={color}>a</MuiButton>, ROLES],
  ['MuiFab', (color) => <MuiFab color={color}>a</MuiFab>, ROLES],
  ['MuiChip clickable', (color) => <MuiChip label="a" color={color} onClick={noop} />, ROLES],
  ['MuiChip deletable', (color) => <MuiChip label="a" color={color} onDelete={noop} />, ROLES],
  ['MuiChip avatar', (color) => <MuiChip label="a" color={color} avatar={<MuiAvatar>AB</MuiAvatar>} />, ['primary', 'secondary']],
  ['MuiChip avatar, outlined', (color) => <MuiChip label="a" color={color} variant="outlined" avatar={<MuiAvatar>AB</MuiAvatar>} />, ['primary', 'secondary']],
  ['MuiPagination', (color) => <MuiPagination count={3} page={1} color={color as 'primary'} />, ROLES],
];

describe.each(SELECTORS)('%s, role by role', (name, node, painted) => {
  it.each(ROLES)('%s: the override fills only where MUI itself paints `dark` under its ink', (color) => {
    // MUI writes every chip the rules of both its avatar roles: only the chip's own role counts.
    const avatar = `avatarColor${color.charAt(0).toUpperCase()}${color.slice(1)}`;
    const own = (rule: string): boolean => (name.includes('avatar') ? rule.includes(avatar) : !rule.includes('avatarColor'));
    const fills = (components: ThemeOptions['components']) =>
      (cssOf(createTheme({ palette: EVERY_ROLE, components }), node(color)).match(/[^{}]*\{[^{}]*\}/g) ?? []).filter(own).flatMap(fillsIn);
    const mui = painted.includes(color);
    expect(fills({}).includes(ROLE.dark)).toBe(mui);
    expect(fills(hoverFillOverrides()).includes(compact(COMPUTED))).toBe(mui);
  });
});

describe('the overrides', () => {
  it('emit nothing for a role whose `dark` holds', () => {
    const fine = { ...ROLE, main: '#1565c0', dark: '#0d47a1', contrastText: '#fff' };
    const ruled = (components: ThemeOptions['components']) =>
      fillsIn(cssOf(createTheme({ palette: { primary: fine }, components }), <MuiFab color="primary">a</MuiFab>));
    expect(ruled(hoverFillOverrides())).toEqual(ruled({}));
  });

  it.each([
    ['a contained Button', <MuiButton key="b" variant="contained">a</MuiButton>],
    ['a Fab', <MuiFab key="f" color="primary">a</MuiFab>],
    ['a filled Chip', <MuiChip key="c" label="a" color="primary" />],
    ['a selected page', <MuiPagination key="p" count={1} color="primary" />],
  ])('paint a see-through brand solid at rest: %s', (_name, node) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ contrast: { text: 7 }, palette: { primary: 'rgba(21, 101, 192, 0.6)' } })));
    const { main } = theme.palette.primary;
    const { main: fill, contrastText } = solidRole({ palette: theme.palette, contrast: { text: 7 } }, theme.palette.primary);
    const css = cssOf(theme, node);
    expect(css.indexOf(fill)).toBeGreaterThanOrEqual(0);
    // MUI's Button states its fill once more as the variable it paints from.
    const seeThrough = [...css.matchAll(/(?:containedBg|background-color):([^;}]*)/g)].map((rule) => rule[1]?.trim());
    expect(seeThrough.lastIndexOf(fill)).toBeGreaterThan(seeThrough.lastIndexOf(main));
    expect(css.toLowerCase()).toMatch(new RegExp(`color:${contrastText}`));
    expect(exactSeen(contrastText, fill)).toBeGreaterThanOrEqual(7);
  });

  it('leave a role-less colour and an outlined look alone', () => {
    const outside = [
      <MuiFab key="f">a</MuiFab>,
      <MuiButton key="b" variant="outlined">a</MuiButton>,
      <MuiChip key="c" label="a" variant="outlined" color="primary" onClick={noop} />,
      <MuiPagination key="p" count={2} page={1} color="primary" variant="outlined" />,
      // The avatar inside an outlined chip is a fill of its own: its rule is not the chip's.
    ].flatMap((node) => fillsIn(cssOf(held(STATED), node).replace(/[^{}]*avatarColor[^{}]*\{[^}]*\}/g, '')));
    expect(outside.filter((value) => value.includes(STATED) && !value.startsWith('var'))).toEqual([]);
  });
});

describe('the neutral ToggleGroup, whose role is made of greys', () => {
  it('holds the hovered option under its ink, from the greys a host states', () => {
    const [main, dark] = ['#3eb28b', ROLE.dark];
    const theme = createTheme({ palette: { grey: { 700: main, 800: dark } } });
    const contrastText = theme.palette.getContrastText(main);
    const fill = heldSolid({ main, dark, contrastText }, ['#fff'], resolveContrast()).hover;
    expect(fill).not.toBe(dark);
    const css = cssOf(theme, <ToggleGroup color="neutral" options={OPTIONS} value="a" />);
    expect(paintedIn(css, '.Mui-selected:hover')).toBe(compact(fill));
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
});

describe('a component that fills an MUI `Fab` itself', () => {
  it('writes ScrollArea\'s arrow in the ink of the fill, not in the one MUI solved for its grey', () => {
    // White, so it is not the ink the `Fab` has by itself.
    const white = createTheme({ palette: { primary: { main: '#5f61e7', contrastText: '#fff' } } });
    const sheet = cssOf(white, <ScrollArea regionLabel="List" scrollToTopButton scrollToTopLabel="Top">a</ScrollArea>);
    const rest = [...sheet.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((rule) => /MuiFab-root$/.test(rule[1]?.trim() ?? ''));
    const inks = rest.flatMap((rule) => [...(rule[2] ?? '').matchAll(/(?:^|;)color:([^;]*)/g)].map((ink) => ink[1]));
    expect(inks.at(-1)).toBe('#fff');
  });
});

describe("on a gradient Card, MUI's own solids are calculated on its stops", () => {
  const page = createTheme(muiThemeOptionsFrom(createUiTheme({})));
  const card = themeOnGrounds(page, ['#6366f1', '#8b5cf6']);
  const { main, hover, contrastText } = solidRole(onGrounds(card), onGrounds(card).palette.info);

  it.each([
    ['MuiFab', () => <MuiFab color="info">a</MuiFab>],
    ['MuiButton', () => <MuiButton variant="contained" color="info">a</MuiButton>],
    ['MuiChip', () => <MuiChip label="a" color="info" onClick={noop} />],
  ] as const)('%s', (_name, node) => {
    const css = cssOf(card, node());
    expect(fillsIn(css)).toEqual(expect.arrayContaining([compact(main), compact(hover)]));
    expect(compact(css)).toContain(`color:${compact(contrastText)}`);
  });

  it('and stand on them better than the page\'s hover does', () => {
    const { grounds = [] } = card;
    expect(grounds).toHaveLength(2);
    const least = (fill: string) => Math.min(...grounds.map((stop) => exactSeen(fill, stop)));
    expect(least(hover)).toBeGreaterThan(least(solidRole(page, page.palette.info).hover));
  });
});
