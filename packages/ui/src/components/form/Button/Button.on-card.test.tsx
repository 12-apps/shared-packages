/**
 * A FILLED BUTTON WITH A TRANSLUCENT BRAND, ON A GRADIENT CARD OF THAT BRAND (FUT-8028).
 *
 * The two see-through layers made a ground nobody chose the ink for: the label
 * read 8.89:1 before the theme computed its roles, and 3.18:1 after.
 */
import Paper from '@mui/material/Paper/index.js';
import { render, screen } from '@testing-library/react';
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import { createTheme, ThemeProvider, type Theme } from '../../../mui/styles';
import { CARD_INK_VAR } from '../../../provider/card-ink';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn, isTranslucent } from '../../../tokens/hold-contrast';
import { themeHoverFill } from '../../../tokens/scales';
import { createUiTheme } from '../../../tokens/theme';
import { PT_BR_DATA_GRID_COPY, PT_BR_DATA_VIEWS_COPY, PT_BR_SETTING_CARD_COPY, PT_BR_SETTING_SWITCH_COPY } from '../../../pt-BR';
import { Popover } from '../../data-display/Popover/Popover';
import { DataGrid } from '../../data-display/DataGrid/DataGrid';
import { DataViewsCopyProvider } from '../../data-display/DataViews/data-views-copy-context';
import { GridToolbar } from '../../data-display/DataViews/data-views-toolbar';
import { InteractiveTooltip } from '../../data-display/InteractiveTooltip/InteractiveTooltip';
import { ScheduleGrid } from '../../data-display/ScheduleGrid/ScheduleGrid';
import { frameSx } from '../../data-display/ScheduleGrid/ScheduleGrid.styles';
import { Table } from '../../data-display/Table/Table';
import { Tooltip } from '../../data-display/Tooltip/Tooltip';
import { Text } from '../../typography/Text/Text';
import { Dialog } from '../../feedback/Dialog/Dialog';
import { Card } from '../../layout/Card/Card';
import { Drawer } from '../../layout/Drawer/Drawer';
import { Panel } from '../../layout/Panel/Panel';
import { SettingCard } from '../../layout/SettingCard/SettingCard';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle';
import { SettingsLayout } from '../../layout/SettingsLayout/SettingsLayout';
import { Sidebar } from '../../layout/Sidebar/Sidebar';
import { AppHeader } from '../../navigation/AppHeader/AppHeader';
import { Menubar } from '../Menubar/Menubar';

const SEEDS = ['rgba(21, 101, 192, 0.6)', 'rgba(233, 30, 99, 0.6)', 'rgba(14, 159, 110, 0.4)'];
const CASES = SEEDS.flatMap((seed) =>
  (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => (['solid', 'gradient'] as const).map((variant) => ({ seed, mode, text, variant })))),
);

/** The declarations of the button's own rule: at rest, or in its `:hover`. */
const declared = (button: HTMLElement, state: '' | ':hover'): CSSStyleDeclaration[] =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter((rule) => [...button.classList].some((name) => rule.selectorText === `.${name}${state}`))
    .map((rule) => rule.style);
const lastOf = (rules: CSSStyleDeclaration[], property: string): string =>
  rules.map((rule) => rule.getPropertyValue(property)).filter(Boolean).at(-1) ?? '';
/** The colour painted: `var(--name, own)` is the name's value on the nearest element that states it, or `own`. */
const painted = (element: HTMLElement, value: string): string => {
  const [, name, own] = /^var\((--[\w-]+),\s*(.+)\)$/.exec(value) ?? [];
  if (name === undefined || own === undefined) return value;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const stated = getComputedStyle(node).getPropertyValue(name).trim();
    if (stated) return stated === 'initial' ? own : stated;
  }
  return own;
};
const coloursIn = (value: string): string[] => value.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];

describe('a filled Button of a translucent brand on a gradient Card', () => {
  it.each(CASES)('$variant holds $text at rest and hovered, $seed $mode', ({ seed, mode, text, variant }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: { primary: seed } })));
    render(
      <ThemeProvider theme={theme}>
        <Card variant="gradient">
          <Button variant={variant} data-testid="on-card">Abrir</Button>
        </Card>
      </ThemeProvider>,
    );
    const button = screen.getByTestId('on-card');
    const rest = declared(button, '');
    const ink = lastOf(rest, 'color');
    const property = variant === 'solid' ? 'background-color' : 'background';
    const fills = [rest, ...(variant === 'solid' ? [declared(button, ':hover')] : [])].flatMap((rules) => coloursIn(lastOf(rules, property)));

    expect(fills).toHaveLength(2);
    for (const fill of fills) {
      expect(isTranslucent(fill), fill).toBe(false);
      expect(exactSeen(ink, fill), fill).toBeGreaterThanOrEqual(text);
    }
  });

  it('keeps the fill as typed off the card', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: SEEDS[0] as string } })));
    render(
      <ThemeProvider theme={theme}>
        <Button data-testid="off-card">Abrir</Button>
      </ThemeProvider>,
    );
    expect(isTranslucent(lastOf(declared(screen.getByTestId('off-card'), ''), 'background-color'))).toBe(true);
  });
});

/** `fill` seen over each stop of the card, which is what a see-through label is read on. */
const under = (theme: Theme, fill: string): string[] =>
  [theme.palette.primary.main, themeHoverFill(theme, theme.palette.primary)].map((stop) => inkOn(fill === 'transparent' ? 'rgba(0,0,0,0)' : fill, stop));

describe('a see-through Button on a gradient Card', () => {
  const cases = (['light', 'dark'] as const).flatMap((mode) =>
    (['outline', 'ghost', 'text'] as const).flatMap((variant) => (['primary', 'danger', 'neutral'] as const).map((color) => ({ mode, variant, color }))),
  );

  // The brand on the brand: 1.08:1 before the fill was held, 1.00:1 after.
  it.each(cases)('$variant $color writes the card\u2019s ink at rest and hovered, $mode', ({ mode, variant, color }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    render(
      <ThemeProvider theme={theme}>
        <Card variant="gradient">
          <Button variant={variant} color={color} data-testid="on-card">Abrir</Button>
        </Card>
      </ThemeProvider>,
    );
    const button = screen.getByTestId('on-card');
    const [rest, hover] = [declared(button, ''), declared(button, ':hover')];
    const card = theme.palette.primary.contrastText;
    expect(painted(button, lastOf(rest, 'color'))).toBe(card);
    expect(painted(button, lastOf(hover, 'color'))).toBe(card);
    for (const ground of under(theme, lastOf(rest, 'background-color'))) expect(exactSeen(card, ground)).toBeGreaterThanOrEqual(4.5);
  });
});

/** Each lays its own paper. The first four leave the card's DOM through a portal and keep its React context. */
const SURFACES: Record<string, (content: React.ReactElement) => React.ReactElement> = {
  Dialog: (content) => <Dialog open>{content}</Dialog>,
  Drawer: (content) => <Drawer open onClose={() => undefined}>{content}</Drawer>,
  Popover: (content) => <Popover open anchorEl={document.body}>{content}</Popover>,
  'nonModal Popover': (content) => <Popover nonModal open anchorEl={document.body}>{content}</Popover>,
  'Paper in place': (content) => <Paper>{content}</Paper>,
  Panel: (content) => <Panel title="Entrega">{content}</Panel>,
  SettingCard: (content) => <SettingCard title="Entrega" copy={PT_BR_SETTING_CARD_COPY} defaultOpen onSave={() => undefined}>{content}</SettingCard>,
  SettingGroup: (content) => <SettingGroup title="Entrega" checked onChange={() => undefined} copy={PT_BR_SETTING_SWITCH_COPY} inactiveHint="Ative">{content}</SettingGroup>,
  SettingToggle: (content) => <SettingToggle title="Entrega" checked onChange={() => undefined} copy={PT_BR_SETTING_SWITCH_COPY} titleAction={content} />,
  Table: (content) => <Table emptyText="Vazio"><tbody><tr><td>{content}</td></tr></tbody></Table>,
  'DataGrid header': (content) => <DataGrid copy={PT_BR_DATA_GRID_COPY} emptyText="Vazio" rows={[{ nome: 'Ana' }]} columns={[{ id: 'nome', header: content }]} />,
  'pinned DataViews toolbar': (content) => (
    <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
      <GridToolbar {...({ sticky: true, testIdPrefix: 'lista', selectedRows: [{}], selectionExtra: content } as unknown as React.ComponentProps<typeof GridToolbar>)} />
    </DataViewsCopyProvider>
  ),
  'ScheduleGrid corner': (content) => <ScheduleGrid columns={[]} groups={[]} cell={() => ({ blocks: [] })} corner={content} />,
  Sidebar: (content) => <Sidebar>{content}</Sidebar>,
  AppHeader: (content) => <AppHeader actions={content} />,
  'vertical Menubar': (content) => <Menubar ariaLabel="Menu" orientation="vertical" items={[]} endContent={content} />,
  'SettingsLayout card rail': (content) => <SettingsLayout railVariant="card" navVariant="drilldown" title={content} groups={[]}>{null}</SettingsLayout>,
};

describe('a see-through Button on a paper written inside a gradient Card', () => {
  const cases = Object.keys(SURFACES).flatMap((surface) =>
    (['light', 'dark'] as const).flatMap((mode) => (['outline', 'ghost', 'text', 'glass'] as const).map((variant) => ({ surface, mode, variant }))),
  );

  it.each(cases)('$variant in a $surface writes its own ink, not the card\u2019s, $mode', ({ surface, mode, variant }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const button = <Button variant={variant} data-testid="on-paper">Abrir</Button>;
    const inks = (): string[] => {
      const drawn = screen.getByTestId('on-paper');
      return (['', ':hover'] as const).map((state) => painted(drawn, lastOf(declared(drawn, state), 'color')));
    };
    const { unmount } = render(<ThemeProvider theme={theme}>{button}</ThemeProvider>);
    const own = inks();
    unmount();
    render(
      <ThemeProvider theme={theme}>
        <Card variant="gradient">{SURFACES[surface]?.(button)}</Card>
      </ThemeProvider>,
    );
    expect(own).not.toContain(theme.palette.primary.contrastText);
    expect(inks()).toEqual(own);
  });
});

it.each(['light', 'dark'] as const)('an uncoloured Text in a plain cell of a Table on a gradient Card writes the page\u2019s ink, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const cell = <Text data-testid="word">Bebidas</Text>;
  render(<ThemeProvider theme={theme}><Card variant="gradient">{SURFACES.Table?.(cell)}</Card><p data-testid="page" style={{ color: theme.palette.text.primary }} /></ThemeProvider>);
  const ink = (drawn: Element | null): string => window.getComputedStyle(drawn as Element).color;
  const word = screen.getByTestId('word');
  expect(ink(word)).toBe('inherit');
  expect(ink(word.closest('td'))).toBe(ink(screen.getByTestId('page')));
});

// Its names lie on the card itself while the days fit, and on the page's ground once they are pinned.
it.each(['light', 'dark'] as const)('a Button in a ScheduleGrid name writes the card\u2019s ink until the names are pinned, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const rows = [{ id: 'ana', label: 'Ana', chips: <Button variant="outline" data-testid="in-name">Abrir</Button> }];
  render(
    <ThemeProvider theme={theme}>
      <Card variant="gradient"><ScheduleGrid columns={[]} groups={[{ title: 'Sala', rows }]} cell={() => ({ blocks: [] })} /></Card>
    </ThemeProvider>,
  );
  const button = screen.getByTestId('in-name');
  expect(painted(button, lastOf(declared(button, ''), 'color'))).toBe(theme.palette.primary.contrastText);
  const pinned = JSON.stringify((frameSx(0, false) as (own: Theme) => object)(theme), (key, value: unknown) => (key === '& [role="rowheader"], & [data-sg-corner]' ? { pinned: value } : value));
  expect(pinned).toContain(`"${CARD_INK_VAR}":"initial"`);
  expect(pinned).toContain(`"color":"${theme.palette.text.primary}"`);
});

/** The bubbles that paint their ground, each open on `content`. */
const BUBBLES: Record<string, (content: React.ReactElement) => React.ReactElement> = {
  Tooltip: (content) => <Tooltip open dataTestId="tip" title={content}><span>i</span></Tooltip>,
  'light Tooltip': (content) => <Tooltip open variant="light" dataTestId="tip" title={content}><span>i</span></Tooltip>,
  'light InteractiveTooltip': (content) => <InteractiveTooltip open variant="light" dataTestId="tip" hoverContent={content} pinnedContent={content}><span>i</span></InteractiveTooltip>,
  InteractiveTooltip: (content) => <InteractiveTooltip open dataTestId="tip" hoverContent={content} pinnedContent={content}><span>i</span></InteractiveTooltip>,
};

describe.each(Object.keys(BUBBLES))('a see-through Button in a %s', (bubbleName) => {
  const cases = (['light', 'dark'] as const).flatMap((mode) =>
    (['page', 'gradient Card'] as const).flatMap((place) => (['outline', 'ghost', 'text', 'glass'] as const).map((variant) => ({ mode, place, variant }))),
  );

  // The brand on the dark bubble: `ghost` and `text` 2.09:1 on main, light.
  it.each(cases)('$variant reads on the bubble, from a $place, $mode', ({ mode, place, variant }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const tip = BUBBLES[bubbleName]?.(<Button variant={variant} data-testid="in-tip">Abrir</Button>);
    render(<ThemeProvider theme={theme}>{place === 'page' ? tip : <Card variant="gradient">{tip}</Card>}</ThemeProvider>);
    const button = screen.getByTestId('in-tip');
    const bubble = getComputedStyle(screen.getByTestId('tip-content'));
    for (const state of ['', ':hover'] as const) {
      const ink = painted(button, lastOf(declared(button, state), 'color'));
      expect(exactSeen(ink, bubble.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // White on the see-through fill over the white bubble: 4.59:1 on main, 2.65:1 before the bubble stated its ink.
  it.each(['light', 'dark'] as const)('a solid of a translucent brand reads on the bubble, %s', (mode) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: SEEDS[0] as string } })));
    render(<ThemeProvider theme={theme}>{BUBBLES[bubbleName]?.(<Button data-testid="in-tip">Abrir</Button>)}</ThemeProvider>);
    const button = screen.getByTestId('in-tip');
    const bubble = getComputedStyle(screen.getByTestId('tip-content'));
    for (const state of ['', ':hover'] as const) {
      const fill = lastOf(declared(button, state), 'background-color');
      expect(exactSeen(lastOf(declared(button, ''), 'color'), inkOn(fill, bubble.backgroundColor))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
