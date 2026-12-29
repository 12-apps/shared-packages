/** Every surface that raises a paper, and what opens it: the subjects of the raised-paper tests (FUT-7379). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';

import { AlertDialog } from '../components/data-display/AlertDialog';
import { ChartTooltipContent } from '../components/data-display/Chart';
import { DataViewsGrid } from '../components/data-display/DataViews/DataViewsGrid';
import { DataViewsCopyProvider } from '../components/data-display/DataViews/data-views-copy-context';
import { DataViewsExportMenu } from '../components/data-display/DataViews/data-views-export';
import { MoreFilters } from '../components/data-display/DataViews/data-views-more-filters';
import { RangePill } from '../components/data-display/DataViews/data-views-range-pill';
import { Popover } from '../components/data-display/Popover';
import { Sheet } from '../components/data-display/Sheet';
import { Dialog } from '../components/feedback/Dialog';
import { StackedModal } from '../components/feedback/StackedModal';
import { UsableModalStacked as UsableModalPanel } from '../components/feedback/UsableModal/UsableModal.modal';
import { UsableModalSheet } from '../components/feedback/UsableModal/UsableModal.sheet';
import { Autocomplete } from '../components/form/Autocomplete';
import { Command } from '../components/form/Command';
import { CreatableSelect } from '../components/form/CreatableSelect';
import { HeaderActions } from '../components/form/HeaderActions';
import { Menubar } from '../components/form/Menubar';
import { SearchPalette } from '../components/form/SearchPalette';
import { Select } from '../components/form/Select';
import { ColumnsMenu, MultiSelectDropdown, SavedViewsMenu, SortByDropdown, ViewSelector } from '../components/layout/ContentToolbar';
import type { SavedViewsLabels } from '../components/layout/ContentToolbar/ContentToolbar.types';
import { Dashboard } from '../components/layout/Dashboard';
import { Drawer } from '../components/layout/Drawer';
import { ContextMenu } from '../components/navigation/ContextMenu';
import { DropdownMenu } from '../components/navigation/DropdownMenu';
import { Pagination } from '../components/navigation/Pagination';
import { RailCreateMenu } from '../components/navigation/SectionNav/SectionNav.railCreate';
import { EN_US_SECTION_NAV_COPY } from '../en-US.navigation';
import { createTheme } from '../mui/styles';
import { PT_BR_AUTOCOMPLETE_COPY, PT_BR_DATA_VIEWS_COPY } from '../pt-BR';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { createUiTheme } from '../tokens/theme';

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
/** The library's own dark theme: the page and the paper are one colour. */
export const plain = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })));
/** A host's night palette: the green-grey paper, its secondary ink and its red. */
export const night = createTheme({
  ...base,
  palette: { ...base.palette, text: { ...base.palette.text, secondary: '#A5AEA3' }, error: { ...base.palette.error, main: '#DF8D81' } },
});
export const day = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
export type Theme = typeof night;

export const noop = vi.fn();
export const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
];
const items = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
];
export const anchor = document.body;
Element.prototype.scrollIntoView ??= noop;
export const openContext = (): void => void fireEvent.contextMenu(screen.getByTestId('open'));
const press = (id: string) => (): void => void fireEvent.click(screen.getByTestId(id));
const pressFirst = (): void => void fireEvent.click(screen.getAllByRole('button')[0]!);
const pressButton = (name: string) => (): void => void fireEvent.click(screen.getByRole('button', { name }));
export const openCombobox = (): void => void fireEvent.mouseDown(screen.getByRole('combobox'));

const range = { id: 'n', label: 'N', kind: 'number', accessor: () => 1 } as const;
const viewLabels = new Proxy({} as SavedViewsLabels, { get: (_, key) => String(key) });
const savedViews = (
  <SavedViewsMenu testIdPrefix="v" labels={viewLabels} views={[{ id: 'a', name: 'Alpha', isOwner: true, isDefault: false, pinned: true, shared: false }]} onApply={noop} onSelectMain={noop} onSaveCurrent={noop} onEdit={noop} onDelete={noop} onSetDefault={noop} onTogglePin={noop} onToggleShare={noop} onManageAll={noop} />
);

/** Saved views, so that the panel draws the button that opens them. */
const VIEW = {
  dirty: false, onReset: noop, onSaveAs: noop,
  nav: { views: [], onSelectView: noop, onEditView: noop, onPatchView: noop, onDeleteView: noop },
};

/** Each surface that raises a paper, and what opens it. */
export const SURFACES: Array<[string, ReactElement, (() => void)?]> = [
  ...(['default', 'glass', 'fullscreen', 'drawer', 'bottom-sheet', 'side-panel'] as const).map((variant): [string, ReactElement] => [
    `Dialog ${variant}`,
    <Dialog open variant={variant} onClose={noop}>x</Dialog>,
  ]),
  ['Dialog default as glass', <Dialog open glass onClose={noop}>x</Dialog>],
  ['StackedModal glass', <StackedModal open glass backLabel="Back" onClose={noop}>x</StackedModal>],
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
  ...(['default', 'arrow', 'glass'] as const).map((variant): [string, ReactElement] => [
    `Popover ${variant}`,
    <Popover open variant={variant} anchorEl={anchor}>x</Popover>,
  ]),
  ...(['default', 'glass', 'minimal'] as const).map((variant): [string, ReactElement] => [
    `DropdownMenu ${variant}`,
    <DropdownMenu open variant={variant} anchorEl={anchor} items={items} onClose={noop} />,
  ]),
  ...(['default', 'glass', 'dark'] as const).map((variant): [string, ReactElement, () => void] => [
    `ContextMenu ${variant}`,
    <ContextMenu variant={variant} items={items}><i data-testid="open" /></ContextMenu>,
    openContext,
  ]),
  ['Select', <Select options={options} />, openCombobox],
  ['Select with a caller menu', <Select options={options} MenuProps={{ sx: { zIndex: 9 } }} />, openCombobox],
  ['searchable Select', <Select searchable noOptionsText="None" options={options} />, openCombobox],
  ['CreatableSelect', <CreatableSelect value="" options={options} noOptionsText="None" createOptionLabel={String} onChange={noop} onCreate={noop} />, openCombobox],
  ['Autocomplete', <Autocomplete copy={PT_BR_AUTOCOMPLETE_COPY} value="a" suggestions={items} onChange={noop} />, () => void fireEvent.focusIn(screen.getByRole('combobox'))],
  ['SearchPalette', <SearchPalette value="a" items={items} getKey={String} getPrimary={String} submitAllLabel={String} submitKeyLabel="Enter" placeholder="Search" noResultsLabel="None" onChange={noop} onSelect={noop} />],
  ['Pagination', <Pagination page={1} count={3} showItemsPerPage onItemsPerPageChange={noop} pageSizeLabel="Rows" onChange={noop} />, openCombobox],
  ['Menubar', <Menubar ariaLabel="Main" items={[{ id: 'f', label: 'File', children: items }]} />, () => void fireEvent.click(screen.getByText('File'))],
  ['ColumnsMenu', <ColumnsMenu columns={[{ id: 'a', label: 'Alpha', visible: true }]} ariaLabel="Columns" onToggle={noop} />, pressButton('Columns')],
  ['ViewSelector', <ViewSelector viewMode="list" cardSizeLabel="Size" zoom={[50]} onViewModeChange={noop} onZoomChange={noop} />, pressFirst],
  ['SortByDropdown', <SortByDropdown orderHeading="Order" sortHeading="Sort" triggerPrefix="By" fields={items.map(({ id, label }) => ({ value: id, label }))} activeField="a" onFieldChange={noop} />, pressFirst],
  ['MultiSelectDropdown', <MultiSelectDropdown label="Kind" options={options} selected={new Set<string>()} clearLabel="Clear" clearText="Clear" extraOptionsHeading="More" onToggle={noop} onClear={noop} />, pressFirst],
  ['SavedViewsMenu', savedViews, press('v-button')],
  ['SavedViewsMenu row menu', savedViews, () => (press('v-button')(), press('v-kebab-a')())],
  ['HeaderActions', <HeaderActions testIdPrefix="h" moreLabel="More" actions={items.map(({ id, label }) => ({ id, text: label, icon: null, onClick: noop }))} />, press('h-more-trigger')],
  ['SectionNav rail', <RailCreateMenu testId="r" linkComponent={undefined} copy={EN_US_SECTION_NAV_COPY} menu={{ label: 'New', title: 'New', icon: null, groups: [{ id: 'g', title: 'G', entries: [{ id: 'a', label: 'Alpha', icon: null }] }] }} />, press('r')],
  ['DataViews export', <DataViewsExportMenu testIdPrefix="g" config={{ onExport: noop }} query={{} as never} totalCount={1} selectedIds={[]} columns={[]} />, press('g-export-trigger')],
  ['DataViews range', <RangePill testIdPrefix="g" field={range} value={{}} onChange={noop} />, press('g-range-n')],
  ['DataViews more filters', <MoreFilters testIdPrefix="g" fields={[{ id: 'n', label: 'N', group: 'range', range }]} pills={{}} ranges={{}} anyApplied={false} onClearAll={noop} onTogglePill={noop} onChangeRange={noop} />, press('g-more-filters')],
  ['DataViews display panel', <DataViewsGrid testIdPrefix="g" rows={[]} fields={[]} columns={[{ id: 'a', header: 'A', accessor: 'a' }]} getRowId={String} displayView={VIEW} />, press('g-display-trigger')],
  ['Dashboard info', <Dashboard testIdPrefix="d"><Dashboard.Info title="T" ariaLabel="Info">x</Dashboard.Info></Dashboard>, pressButton('Info')],
  ['Dashboard settings', <Dashboard testIdPrefix="d"><Dashboard.Settings title="T" ariaLabel="Settings" closeLabel="Close">x</Dashboard.Settings></Dashboard>, pressButton('Settings')],
  ['Dashboard export', <Dashboard testIdPrefix="d"><Dashboard.Export label="Export" onExport={noop} /></Dashboard>, press('d-export-trigger')],
  ['Chart tooltip', <ChartTooltipContent active label="Mon" payload={[{ name: 'Sales', value: 3, color: '#fff' }]} />],
];

/** The surface's own paper: the last one the document holds, as an overlay is appended to it. */
export function open(theme: Theme, element: ReactElement, act?: () => void): HTMLElement {
  render(
    <ThemeProvider theme={theme}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{element}</DataViewsCopyProvider>
    </ThemeProvider>,
  );
  act?.();
  const papers = document.querySelectorAll<HTMLElement>('.MuiPaper-root');
  const paper = papers[papers.length - 1];
  if (paper === undefined) throw new Error('no paper is open');
  return paper;
}


/**
 * Lets the test worker answer its runner. These tests are many and never wait,
 * so on a slow machine the worker stays silent past the runner's 60 s limit and
 * the run fails with every test green (`Timeout calling "onTaskUpdate"`).
 */
export const answerTheRunner = (): Promise<void> => new Promise((resolve) => void setImmediate(resolve));
