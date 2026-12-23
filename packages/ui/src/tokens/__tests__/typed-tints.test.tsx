/**
 * NO WASH READS LOWER BECAUSE THE SOLID FILL MOVED (FUT-8028).
 *
 * A theme moves a brand fill so that its label reads on it. A wash of that fill has no label
 * of its own, so it is painted from the brand as the host typed it, at rest, hovered and pressed.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles';
import MuiAutocomplete from '@mui/material/Autocomplete/index.js';
import MuiListItemButton from '@mui/material/ListItemButton/index.js';
import MuiMenuItem from '@mui/material/MenuItem/index.js';
import MuiTableRow from '@mui/material/TableRow/index.js';
import MuiTextField from '@mui/material/TextField/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Alert } from '../../components/data-display/Alert/Alert';
import { Badge } from '../../components/data-display/Badge/Badge';
import { Banner } from '../../components/data-display/Banner/Banner';
import { Chip } from '../../components/data-display/Chip/Chip';
import { Table } from '../../components/data-display/Table/Table';
import { Dialog } from '../../components/feedback/Dialog';
import { Modal, ModalContent } from '../../components/feedback/Modal';
import { Button } from '../../components/form/Button/Button';
import { Command } from '../../components/form/Command/Command';
import { Input } from '../../components/form/Input/Input';
import { Label } from '../../components/form/Label/Label';
import { PickerSheet } from '../../components/form/PickerSheet';
import { RadioGroup } from '../../components/form/RadioGroup/RadioGroup';
import { Select } from '../../components/form/Select/Select';
import { Toggle } from '../../components/form/Toggle/Toggle';
import { SettingsSectionChips } from '../../components/layout/SettingsLayout/SettingsSectionChips';
import { Breadcrumbs } from '../../components/navigation/Breadcrumbs/Breadcrumbs';
import { CommandPalette } from '../../components/navigation/CommandPalette/CommandPalette';
import { ContextMenu } from '../../components/navigation/ContextMenu';
import { DropdownMenu } from '../../components/navigation/DropdownMenu';
import { NavigationMenu } from '../../components/navigation/NavigationMenu/NavigationMenu';
import { Pagination } from '../../components/navigation/Pagination/Pagination';
import { Tabs } from '../../components/navigation/Tabs/Tabs';
import { Blockquote } from '../../components/typography/Blockquote/Blockquote';
import { Code } from '../../components/typography/Code';
import { Text } from '../../components/typography/Text/Text';
import { PT_BR_COMMAND_PALETTE_COPY } from '../../pt-BR';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { alpha, blend, darken, lighten } from '../color';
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
  ['Dialog gradient', <Dialog open gradient title="Pedido" onClose={() => undefined}>Texto</Dialog>],
  ['Modal gradient', <Modal open gradient onClose={() => undefined}><ModalContent>Texto</ModalContent></Modal>],
  ['Command row', <Command open items={[{ id: 'a', label: 'Mesa' }]} />],
  ['CommandPalette row', <CommandPalette open onClose={() => undefined} copy={PT_BR_COMMAND_PALETTE_COPY} commands={[{ id: 'a', label: 'Mesa', category: 'Geral', action: () => undefined }]} />],
  ['PickerSheet row', <PickerSheet open onClose={() => undefined} kicker="Passo" title="Mesa" searchPlaceholder="Buscar" searchLabel="Buscar" closeLabel="Fechar" foot="1" onPick={() => undefined} items={[{ id: 'a', label: 'Um', selected: true }]} />],
  ['DropdownMenu row', <DropdownMenu items={[{ id: 'a', label: 'Um' }, { id: 'b', label: 'Dois', color: 'primary' }]} trigger={<button>menu</button>} />],
  ['Code inline', <Code variant="inline">a = 1</Code>],
  ['Code highlight', <Code variant="highlight">a = 1</Code>],
  ['Settings strip', <SettingsSectionChips items={[{ id: 'a', label: 'Marca', href: '#' }, { id: 'b', label: 'Horários', href: '#', status: 'attention' }]} activeItemId="a" ariaLabel="Seções" linkComponent="a" testIdPrefix="s" />],
  ...(['default', 'striped', 'gradient'] as const).map((variant): [string, ReactElement] => [`Table ${variant}`, <Table variant={variant} hoverable selectable selectedRows={[0]} emptyText="Vazio" columns={[{ key: 'a', label: 'A' }]} data={[{ a: 1 }, { a: 2 }]} />]),
  ...(['default', 'rounded', 'dots', 'minimal'] as const).map((variant): [string, ReactElement] => [`Pagination ${variant}`, <Pagination variant={variant} page={1} count={3} pageSizeLabel="Por página" onChange={() => undefined} />]),
  ...(['horizontal', 'vertical'] as const).map((variant): [string, ReactElement] => [`NavigationMenu ${variant}`, <NavigationMenu variant={variant} items={[{ id: 'a', label: 'Um', active: true }, { id: 'b', label: 'Dois' }]} />]),
  ['Blockquote default', <Blockquote color="primary">Texto</Blockquote>],
  ['Blockquote bordered', <Blockquote variant="bordered" color="primary">Texto</Blockquote>],
  ['Text code', <Text variant="code">a = 1</Text>],
  ['Badge secondary', <Badge variant="secondary" color="primary" badgeContent={1} />],
  ['Label filled', <Label variant="filled" color="primary">Nome</Label>],
  ['Toggle soft', <Toggle variant="soft" color="primary" value="a" selected>Um</Toggle>],
  ['Input gradient', <Input variant="gradient" />],
  ['Select gradient', <Select variant="gradient" options={OPTIONS} value="a" />],
  ['MUI menu row', <MuiMenuItem selected>Um</MuiMenuItem>],
  ['MUI list row', <MuiListItemButton selected>Um</MuiListItemButton>],
  ['MUI table row', <table><tbody><MuiTableRow selected hover /></tbody></table>],
  ['MUI option', <MuiAutocomplete open options={['Um', 'Dois']} value="Um" renderInput={(params) => <MuiTextField {...params} />} />],
];

const rgb = (colour: string): string => rgbaValues(colour).slice(0, 3).join();
/** The CSS rules of the classes in the document: Emotion keeps those of every earlier render too. */
const rules = (): string[] => {
  const classes = Array.from(document.querySelectorAll('[class]')).flatMap((node) => Array.from(node.classList)).filter((name) => name.startsWith('css-'));
  return Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText))
    .filter((css) => classes.some((name) => css.includes(`.${name}`)));
};
/** MUI's own washes that lie under no text here: the radio control's, a scrollbar's, a page item's that `Pagination` paints over. */
const NOT_UNDER_TEXT = /MuiRadio-root:hover|scrollbar|focusVisible|hover: none|-MuiPaginationItem-root\.Mui-selected/u;
/** Every see-through colour painted as a ground, as `r,g,b`; the later of two rules of one selector is the one painted. */
const washColours = (): number[][] =>
  Array.from(new Map(rules().map((css) => [css.slice(0, css.indexOf('{')), css])).values())
    .filter((css) => !NOT_UNDER_TEXT.test(css))
    .flatMap((css) => css.match(/background(?:-color|-image)?:[^;}]+/gu) ?? [])
    .flatMap((ground) => ground.match(/rgba\([^)]+\)/gu) ?? [])
    .map(rgbaValues);
const washes = (): string[] => washColours().map((colour) => colour.slice(0, 3).join());

describe.each(['light', 'dark'] as const)('a wash is painted from the brand as typed, %s', (mode) => {
  afterEach(cleanup);
  it.each(PARTS)('%s', (_name, part) => {
    const theme = themeAt(mode);
    const { main, declared } = theme.palette.primary as unknown as { main: string; declared: { main: string } };
    expect(rgb(main)).not.toBe(rgb(declared.main));
    render(<ThemeProvider theme={theme}>{part}</ThemeProvider>);
    const trigger = screen.queryByText('menu');
    if (trigger) fireEvent.click(trigger);
    expect(washes()).toContain(rgb(declared.main));
    expect(washes()).not.toContain(rgb(main));
  });
});

it.each(['light', 'dark'] as const)('a hovered ContextMenu row is washed in the brand as typed, %s', (mode) => {
  const theme = themeAt(mode);
  const { main, declared } = theme.palette.primary as unknown as { main: string; declared: { main: string } };
  render(<ThemeProvider theme={theme}><ContextMenu items={[{ id: 'a', label: 'Um' }]}><div>area</div></ContextMenu></ThemeProvider>);
  fireEvent.contextMenu(screen.getByText('area'));
  expect(washes()).toContain(rgb(declared.main));
  expect(washes()).not.toContain(rgb(main));
  cleanup();
});

it.each(['light', 'dark'] as const)('the ground of a Settings entry that needs attention is mixed from the warning as typed, %s', (mode) => {
  const { palette } = themeAt(mode);
  const { main, declared } = palette.warning as unknown as { main: string; declared: { main: string } };
  expect(main).not.toBe(declared.main);
  expect(softSignal({ palette } as Theme, 'warning')).toBe(softSignal({ palette: { ...palette, warning: { ...palette.warning, main: declared.main, declared: undefined } } } as unknown as Theme, 'warning'));
});

it.each(['light', 'dark'] as const)('a see-through filled Chip is painted solid, so its label reads on any ground, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 }, palette: { primary: 'rgba(21, 101, 192, 0.6)' } })));
  render(<ThemeProvider theme={theme}><Chip label="Novo" color="primary" onClick={() => undefined} /></ThemeProvider>);
  const { backgroundColor, color } = getComputedStyle(document.querySelector('.MuiChip-root') as HTMLElement);
  expect(rgbaValues(backgroundColor)[3] ?? 1).toBe(1);
  expect(exactSeen(color, backgroundColor)).toBeGreaterThanOrEqual(7);
  cleanup();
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

const HUES = ['#6366F1', '#0E9F6E', '#A112A1', '#D42B1F', '#D97706', '#1565C0', '#64A1AE'];

/**
 * A muted line sits on these washes. Before the theme moved a brand they were laid from the typed
 * colour, so that ratio is the floor: 7 where it reached 7, and no more than 0.02 under it elsewhere.
 */
describe.each(['light', 'dark'] as const)('muted text on every wash at a declared 7, %s', (mode) => {
  afterEach(cleanup);
  it.each(HUES)('%s reads no lower than on the wash of the colour as typed', (primary) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 }, palette: { primary } })));
    const { background, text } = theme.palette;
    render(<ThemeProvider theme={theme}>{PARTS.map(([name, part]) => <div key={name}>{part}</div>)}</ThemeProvider>);
    const typed = rgbaValues(primary).slice(0, 3);
    const read = (rgbOf: number[], strength: number, ground: string) => exactSeen(text.secondary, blend(ground, `rgb(${rgbOf.join()})`, strength));
    const brand = [typed, rgbaValues(theme.palette.primary.main).slice(0, 3)].map(String);
    const laid = washColours().filter((wash) => brand.includes(String(wash.slice(0, 3))) && (wash[3] ?? 1) <= 0.3);
    expect(laid.length).toBeGreaterThan(20);
    const lower = laid.flatMap(([r = 0, g = 0, b = 0, strength = 1]) => [background.default, background.paper].filter((ground) =>
      read([r, g, b], strength, ground) < Math.min(7, read(typed, strength, ground) - 0.02)));
    expect(lower).toEqual([]);
  });
});

/** The stock roles move at a declared 7; a role the host seeds in a hue that takes no label moves at 4.5 too. */
describe.each([
  ['stock at 7, light', createUiTheme({ mode: 'light', contrast: { text: 7 } }), ['success', 'warning', 'danger', 'info']],
  ['stock at 7, dark', createUiTheme({ mode: 'dark', contrast: { text: 7 } }), ['danger']],
  ['a seeded danger at 4.5', createUiTheme({ mode: 'light', contrast: { text: 4.5 }, palette: { danger: '#E5484D' } }), ['danger']],
] as const)('the ground of an Alert and a Banner is mixed from the role as declared, %s', (_name, ui, roles) => {
  afterEach(cleanup);
  const theme = createTheme(muiThemeOptionsFrom(ui));
  const groundOf = (part: ReactElement): string => {
    render(<ThemeProvider theme={theme}>{part}</ThemeProvider>);
    return getComputedStyle(screen.getByTestId('part')).backgroundColor;
  };
  it.each([...roles])('%s', (role) => {
    const { main, declared } = ui.palette[role];
    const typed = String(declared?.main);
    expect(rgb(main)).not.toBe(rgb(typed));
    const tint = ui.mode === 'dark' ? darken(typed, 0.8) : lighten(typed, 0.9);
    expect(rgb(groundOf(<Alert variant={role} data-testid="part">Texto</Alert>))).toBe(rgb(tint));
    cleanup();
    expect(groundOf(<Banner variant={role === 'danger' ? 'critical' : role} title="Título" dismissLabel="Fechar" data-testid="part" />)).toBe(alpha(typed, 0.1));
  });
});
