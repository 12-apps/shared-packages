/**
 * WHAT IS WRITTEN ON A RAISED SURFACE READS AT AA AT NIGHT (FUT-7379).
 *
 * MUI lightens a raised paper in dark with a white wash, and a host's inks are
 * tuned for its plain paper: on a night palette secondary text fell from 5.89:1
 * to 3.48:1 on a dialog. MUI's stock dark theme hides it (6.59:1), so every
 * surface here is opened under a host's night palette.
 */
import { getOverlayAlpha, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { paintedGround, paintedImage } from './painted-ground';
import { AlertDialog } from '../components/data-display/AlertDialog';
import { CarouselSlide } from '../components/data-display/Carousel/Carousel.slide';
import { ChartTooltipContent } from '../components/data-display/Chart';
import { Popover } from '../components/data-display/Popover';
import { Sheet } from '../components/data-display/Sheet';
import { Dialog } from '../components/feedback/Dialog';
import { StackedModal } from '../components/feedback/StackedModal';
import { UsableModalStacked as UsableModalPanel } from '../components/feedback/UsableModal/UsableModal.modal';
import { UsableModalSheet } from '../components/feedback/UsableModal/UsableModal.sheet';
import { Autocomplete } from '../components/form/Autocomplete';
import { Button } from '../components/form/Button';
import { Command } from '../components/form/Command';
import { CreatableSelect } from '../components/form/CreatableSelect';
import { FormLabel, FormMessage } from '../components/form/Form';
import { Menubar } from '../components/form/Menubar';
import { SearchPalette } from '../components/form/SearchPalette';
import { Select } from '../components/form/Select';
import { Card } from '../components/layout/Card';
import { ColumnsMenu } from '../components/layout/ContentToolbar';
import { Dashboard } from '../components/layout/Dashboard';
import { Drawer } from '../components/layout/Drawer';
import { ContextMenu } from '../components/navigation/ContextMenu';
import { DropdownMenu } from '../components/navigation/DropdownMenu';
import { Pagination } from '../components/navigation/Pagination';
import { Text } from '../components/typography/Text';
import { createTheme } from '../mui/styles';
import { PT_BR_AUTOCOMPLETE_COPY } from '../pt-BR';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { getContrastRatio } from '../tokens/color';
import { createUiTheme } from '../tokens/theme';
import { CARD_DARK_LIFT } from '../utils/raised-paper';

const AA = 4.5;
const base = createTheme(
  muiThemeOptionsFrom(
    createUiTheme({
      mode: 'dark',
      palette: {
        primary: { main: '#ed7b1f', dark: '#b85a0c', light: '#f39a52', contrastText: '#ffffff' },
        background: { default: '#1c231b', paper: '#283127' },
      },
    }),
  ),
);
/** A host's night palette: the green-grey paper, its secondary ink and its red. */
const night = createTheme({
  ...base,
  palette: { ...base.palette, text: { ...base.palette.text, secondary: '#A5AEA3' }, error: { ...base.palette.error, main: '#DF8D81' } },
});
const day = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
type Theme = typeof night;

const noop = vi.fn();
const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];
const items = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
];
const anchor = document.body;
Element.prototype.scrollIntoView ??= noop;
const press = (id: string) => (): void => void fireEvent.click(screen.getByTestId(id));
const pressButton = (name: string) => (): void => void fireEvent.click(screen.getByRole('button', { name }));
const openCombobox = (): void => void fireEvent.mouseDown(screen.getByRole('combobox'));

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

/** Each surface that raises a paper, and what opens it. */
const SURFACES: Array<[string, ReactElement, (() => void)?]> = [
  ...(['default', 'glass', 'fullscreen', 'drawer', 'bottom-sheet', 'side-panel'] as const).map((variant): [string, ReactElement] => [
    `Dialog ${variant}`,
    <Dialog open variant={variant} onClose={noop}>x</Dialog>,
  ]),
  ['StackedModal', <StackedModal open backLabel="Back" onClose={noop}>x</StackedModal>],
  ['UsableModal', <UsableModalPanel open title="Order" backLabel="Back" onClose={noop}>x</UsableModalPanel>],
  ['UsableModal as a sheet', <UsableModalSheet open title="Order" backLabel="Back" onClose={noop}>x</UsableModalSheet>],
  ...(['default', 'glass'] as const).map((variant): [string, ReactElement] => [
    `AlertDialog ${variant}`,
    <AlertDialog open variant={variant} title="Sure?" cancelText="No" confirmText="Yes" onClose={noop} />,
  ]),
  ...(['default', 'glass', 'elevated', 'minimal'] as const).map((variant): [string, ReactElement] => [
    `Command ${variant}`,
    <Command open variant={variant} onOpenChange={noop}>x</Command>,
  ]),
  ...(['default', 'glass', 'elevated', 'minimal', 'draggable'] as const).map((variant): [string, ReactElement] => [
    `Sheet ${variant}`,
    <Sheet open variant={variant} onOpenChange={noop}>x</Sheet>,
  ]),
  ...(['left', 'bottom', 'glass'] as const).map((variant): [string, ReactElement] => [
    `Drawer ${variant}`,
    <Drawer open variant={variant} onClose={noop}>x</Drawer>,
  ]),
  ...(['default', 'arrow'] as const).map((variant): [string, ReactElement] => [
    `Popover ${variant}`,
    <Popover open variant={variant} anchorEl={anchor}>x</Popover>,
  ]),
  ['DropdownMenu', <DropdownMenu open anchorEl={anchor} items={items} onClose={noop} />],
  ['ContextMenu', <ContextMenu items={items}><i data-testid="open" /></ContextMenu>, () => void fireEvent.contextMenu(screen.getByTestId('open'))],
  ['Select', <Select options={options} />, openCombobox],
  ['Select with a caller menu', <Select options={options} MenuProps={{ sx: { zIndex: 9 } }} />, openCombobox],
  ['searchable Select', <Select searchable noOptionsText="None" options={options} />, openCombobox],
  ['CreatableSelect', <CreatableSelect value="" options={options} noOptionsText="None" createOptionLabel={String} onChange={noop} onCreate={noop} />, openCombobox],
  ['Autocomplete', <Autocomplete copy={PT_BR_AUTOCOMPLETE_COPY} value="a" suggestions={items} onChange={noop} />, () => void fireEvent.focusIn(screen.getByRole('combobox'))],
  ['SearchPalette', <SearchPalette value="a" items={items} getKey={String} getPrimary={String} submitAllLabel={String} submitKeyLabel="Enter" placeholder="Search" noResultsLabel="None" onChange={noop} onSelect={noop} />],
  ['Pagination', <Pagination page={1} count={3} showItemsPerPage onItemsPerPageChange={noop} pageSizeLabel="Rows" onChange={noop} />, openCombobox],
  ['Menubar', <Menubar ariaLabel="Main" items={[{ id: 'f', label: 'File', children: items }]} />, () => void fireEvent.click(screen.getByText('File'))],
  ['ColumnsMenu', <ColumnsMenu columns={[{ id: 'a', label: 'Alpha', visible: true }]} ariaLabel="Columns" onToggle={noop} />, pressButton('Columns')],
  ['Dashboard info', <Dashboard testIdPrefix="d"><Dashboard.Info title="T" ariaLabel="Info">x</Dashboard.Info></Dashboard>, pressButton('Info')],
  ['Dashboard settings', <Dashboard testIdPrefix="d"><Dashboard.Settings title="T" ariaLabel="Settings" closeLabel="Close">x</Dashboard.Settings></Dashboard>, pressButton('Settings')],
  ['Dashboard export', <Dashboard testIdPrefix="d"><Dashboard.Export label="Export" onExport={noop} /></Dashboard>, press('d-export-trigger')],
  ['Chart tooltip', <ChartTooltipContent active label="Mon" payload={[{ name: 'Sales', value: 3, color: '#fff' }]} />],
];

/** The surface's own paper: the last one the document holds, as an overlay is appended to it. */
function open(theme: Theme, element: ReactElement, act?: () => void): HTMLElement {
  render(<ThemeProvider theme={theme}>{element}</ThemeProvider>);
  act?.();
  const papers = document.querySelectorAll<HTMLElement>('.MuiPaper-root');
  const paper = papers[papers.length - 1];
  if (paper === undefined) throw new Error('no paper is open');
  return paper;
}

/** The five things an order sheet writes, in the colours the components draw. */
function inks(theme: Theme): Array<[string, string]> {
  render(
    <ThemeProvider theme={theme}>
      <Text color="secondary" dataTestId="secondary text">x</Text>
      <Text color="primary" dataTestId="primary words">x</Text>
      <Text color="danger" dataTestId="error text">x</Text>
      <Button variant="outline" dataTestId="outline button">x</Button>
      <FormLabel htmlFor="f" dataTestId="field label">x</FormLabel>
      <FormMessage error dataTestId="field error">x</FormMessage>
    </ThemeProvider>,
  );
  const read = ['secondary text', 'primary words', 'error text', 'outline button', 'field label', 'field error'].map(
    (id): [string, string] => [id, getComputedStyle(screen.getByTestId(id)).color],
  );
  cleanup();
  return read;
}

describe('a raised surface under a night palette', () => {
  it.each(SURFACES)('%s: every ink reads at AA on the ground it paints', (_name, element, act) => {
    const written = inks(night);
    const ground = paintedGround(open(night, element, act), night.palette.background.default);
    const short = written.map(([id, ink]) => ({ id, ink, ratio: getContrastRatio(ink, ground) })).filter(({ ratio }) => ratio < AA);
    expect(short, `on ${ground}`).toEqual([]);
  });
});

describe('what the plain paper leaves alone', () => {
  it.each(SURFACES)('%s: by day it is the ground it was', (name, element, act) => {
    const ground = paintedGround(open(day, element, act), day.palette.background.default);
    if (!name.includes('glass')) expect(getContrastRatio(ground, day.palette.background.paper)).toBe(1);
  });

  it.each([
    ['AlertDialog destructive', <AlertDialog open variant="destructive" title="Sure?" cancelText="No" confirmText="Yes" onClose={noop} />],
    ['Dialog gradient', <Dialog open gradient onClose={noop}>x</Dialog>],
    ['Sheet gradient', <Sheet open variant="gradient" gradient onOpenChange={noop}>x</Sheet>],
    ['Command gradient', <Command open variant="gradient" onOpenChange={noop}>x</Command>],
  ])('%s keeps its own image', (_name, element) => {
    expect(paintedImage(open(night, element))).toContain('linear-gradient');
  });

  it('a card inside a carousel is plain', () => {
    const slide = <CarouselSlide item={{ id: 'a', title: 'Alpha', content: 'x' }} index={0} isActive clickable={false} variant="cards" onSelect={noop} />;
    expect(paintedImage(open(night, slide))).toBe('none');
  });

  it('a card on the page keeps the lift that separates it', () => {
    expect(paintedImage(open(night, <Card>x</Card>))).toContain('--Paper-overlay');
  });

  it('counts the lift of that card as MUI draws it', () => {
    expect(CARD_DARK_LIFT).toBe(Number(getOverlayAlpha(1)));
  });
});

/** Files that open a MUI overlay and need no reset, and why. */
const NO_WASH = new Set([
  'data-display/Lightbox/Lightbox.tsx', // its own scrim, through the `background` shorthand
  'data-display/Popover/Popover.notice.tsx', // the paper comes from Popover.tsx
  'form/CategorySelect/CategoryPanelSurface.tsx', // a transparent paper around the panel's own
  'form/NativeSelect/NativeSelect.tsx', // the browser draws the list
  'form/PhoneInput/PhoneInput.tsx', // its own gradient
  'form/PickerSheet/PickerSheet.tsx', // reset in its styles
  'navigation/CommandPalette/CommandPalette.tsx', // its own gradient
  'navigation/NavigationMenu/NavigationMenuItem.tsx', // its own gradient
]);

/* eslint-disable test-flakiness/no-unmocked-fs -- the bundler inlines the sources; no file is read, and the real tree is the subject */
/** Every module under `components`, by path, as its own source text. */
const SOURCES = import.meta.glob<string>('../components/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** A drawn web component: no test, no story, no native half. */
const isWebComponent = (path: string): boolean =>
  path.endsWith('.tsx') && !/(test|stories|native)\.tsx$/.test(path) && !path.includes('__tests__');

const RAISES = /from ['"]@mui\/material\/(Dialog|Drawer|Menu|Popover|Select|SwipeableDrawer)\/index\.js['"]/;

it('a new surface cannot bring the wash back: every file that opens a MUI overlay states a plain paper', () => {
  const opening = Object.entries(SOURCES).filter(([path, source]) => isWebComponent(path) && RAISES.test(source));
  const washed = opening
    .filter(([path, source]) => !/PLAIN_(PAPER|POPUP)/.test(source + (SOURCES[path.replace(/\.tsx$/, '.styles.ts')] ?? '')))
    .map(([path]) => path.replace('../components/', ''));
  expect(opening.length).toBeGreaterThan(NO_WASH.size);
  expect(washed.filter((path) => !NO_WASH.has(path))).toEqual([]);
});
