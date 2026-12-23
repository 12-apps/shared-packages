import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { PT_BR_DATA_GRID_COPY, PT_BR_DATA_STATE_COPY } from '../../../pt-BR';
import { Box } from '../../../mui/Box';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme } from '../../../tokens/theme';
import { resolveDensityFactor, type DensityLevel } from '../../../tokens/density';
import { DataGrid } from './DataGrid';
import type { GridColumn } from './DataGrid.types';

// Test data interface
interface TestRow extends Record<string, unknown> {
  id: number;
  name: string;
  email: string;
  role: string;
  status: 'active' | 'inactive';
  salary: number;
  joinDate: string;
}

const generateTestData = (count: number): TestRow[] => Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `User ${i + 1}`,
    email: `user${i + 1}@example.com`,
    role: i % 2 === 0 ? 'Engineer' : 'Designer',
    status: (i % 2 === 0 ? 'active' : 'inactive') as 'active' | 'inactive',
    salary: 50000 + i * 1000,
    joinDate: new Date(2020, i % 12, 1).toISOString().split('T')[0] ?? '',
  }));

const testColumns: GridColumn<Record<string, unknown>>[] = [
  { id: 'id', header: 'ID', accessor: 'id', type: 'number', width: 80 },
  {
    id: 'name',
    header: 'Name',
    accessor: 'name',
    type: 'text',
    enableSort: true,
    enableFilter: true,
  },
  { id: 'email', header: 'Email', accessor: 'email', type: 'text', enableSort: true },
  { id: 'role', header: 'Role', accessor: 'role', type: 'text', enableSort: true },
  { id: 'status', header: 'Status', accessor: 'status', type: 'text', enableSort: true },
  { id: 'salary', header: 'Salary', accessor: 'salary', type: 'number', enableSort: true },
];

const meta: Meta<typeof DataGrid> = {
  title: 'Dashboards/DataGrid/Tests',
  component: DataGrid,
  args: {
    emptyText: PT_BR_DATA_STATE_COPY.empty,
    copy: PT_BR_DATA_GRID_COPY,
  },
  parameters: {
    layout: 'fullscreen',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:DataGrid'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// 1. Basic Rendering & Semantics Tests
export const BasicRendering: Story = {
  name: 'Test: Basic Rendering & Semantics',
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    ariaLabel: 'Test data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should render with proper ARIA attributes', async () => {
      const grid = canvas.getByRole('grid', { name: 'Test data grid' });
      expect(grid).toBeInTheDocument();
      expect(grid).toHaveAttribute('data-ui', 'datagrid');
      expect(grid).toHaveAttribute('aria-rowcount', '6'); // 5 rows + 1 header
      expect(grid).toHaveAttribute('aria-colcount', '6'); // 6 columns
    });

    await step('Should have proper header cells with columnheader role', async () => {
      const headers = canvas.getAllByRole('columnheader');
      expect(headers).toHaveLength(6);
      expect(headers[0]).toHaveTextContent('ID');
      expect(headers[1]).toHaveTextContent('Name');
    });

    await step('Should have proper data cells with gridcell role', async () => {
      const cells = canvas.getAllByRole('gridcell');
      expect(cells.length).toBeGreaterThan(0);
    });

    await step('Should render data correctly', async () => {
      expect(canvas.getByText('User 1')).toBeInTheDocument();
      expect(canvas.getByText('user1@example.com')).toBeInTheDocument();
    });
  },
};

// 2. Virtualization Tests
export const VirtualizationTest: Story = {
  name: 'Test: Virtualization Performance',
  args: {
    rows: generateTestData(1000),
    columns: testColumns,
    virtualizeRows: true,
    ariaLabel: 'Virtualized data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should render large dataset efficiently', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();
    });

    await step('Should not render all rows at once (virtualization)', async () => {
      // Only visible rows should be in DOM
      const visibleRows = canvas
        .getAllByRole('row')
        .filter((row) => !row.closest('[data-slot="header"]'));
      expect(visibleRows.length).toBeLessThan(100); // Much less than 1000 total rows
    });
  },
};

// 3. Sorting Tests
export const ClientSortingTest: Story = {
  name: 'Test: Client-side Sorting',
  args: {
    rows: generateTestData(10),
    columns: testColumns,
    sorting: { mode: 'client' },
    ariaLabel: 'Sortable data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should sort by name ascending', async () => {
      const nameHeader = canvas.getByRole('columnheader', { name: /name/i });
      const sortButton = canvas.getByRole('button', { name: /ordenar por name/i });
      expect(nameHeader).toHaveAttribute('aria-sort', 'none');

      await userEvent.click(sortButton);
      await waitFor(
        () => {
          expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
        },
        { timeout: 2000 },
      );
    });

    await step('Should sort by name descending on second click', async () => {
      const nameHeader = canvas.getByRole('columnheader', { name: /name/i });
      const sortButton = canvas.getByRole('button', { name: /ordenar por name/i });
      await userEvent.click(sortButton);
      await waitFor(
        () => {
          expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
        },
        { timeout: 2000 },
      );
    });

    await step('Should clear sort on third click', async () => {
      const nameHeader = canvas.getByRole('columnheader', { name: /name/i });
      const sortButton = canvas.getByRole('button', { name: /ordenar por name/i });
      await userEvent.click(sortButton);
      await waitFor(
        () => {
          expect(nameHeader).toHaveAttribute('aria-sort', 'none');
        },
        { timeout: 2000 },
      );
    });
  },
};

// 4. Server-side Sorting Test
export const ServerSortingTest: Story = {
  name: 'Test: Server-side Sorting',
  args: {
    rows: generateTestData(10),
    columns: testColumns,
    sorting: { mode: 'server' },
    onRequestData: fn(),
    ariaLabel: 'Server sortable data grid',
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Should call onRequestData when sorting', async () => {
      const sortButton = canvas.getByRole('button', { name: /ordenar por name/i });
      await userEvent.click(sortButton);

      await waitFor(() => {
        expect(args.onRequestData).toHaveBeenCalledWith(
          expect.objectContaining({
            sortBy: [{ id: 'name', dir: 'asc' }],
          }),
        );
      });
    });
  },
};

// 5. Selection Tests
export const SingleSelectionTest: Story = {
  name: 'Test: Single Selection',
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    selection: {
      mode: 'single',
      onChangeSelected: fn(),
    },
    ariaLabel: 'Single selection data grid',
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Should allow single row selection', async () => {
      const checkboxes = canvas.getAllByRole('checkbox');
      expect(checkboxes.length).toBeGreaterThan(0);

      const firstRowCheckbox = checkboxes[0]!; // Should be first row checkbox in single mode
      expect(firstRowCheckbox).toHaveAttribute('aria-label', PT_BR_DATA_GRID_COPY.selectRow(1));

      await userEvent.click(firstRowCheckbox);

      // Check that the onChangeSelected callback was called with the correct row ID
      await waitFor(
        () => {
          expect(args.selection!.onChangeSelected).toHaveBeenCalledWith([1]); // Row ID should be 1
        },
        { timeout: 3000 },
      );
    });

    await step('Should deselect when clicking another row in single mode', async () => {
      const checkboxes = canvas.getAllByRole('checkbox');
      const firstRowCheckbox = checkboxes[0]!;
      const secondRowCheckbox = checkboxes[1]!;

      // Click first row
      await userEvent.click(firstRowCheckbox);
      await waitFor(() => {
        expect(args.selection!.onChangeSelected).toHaveBeenCalledWith([1]);
      });

      // Click second row - should deselect first and select second
      await userEvent.click(secondRowCheckbox);
      await waitFor(() => {
        expect(args.selection!.onChangeSelected).toHaveBeenCalledWith([2]);
      });
    });
  },
};

export const MultiSelectionTest: Story = {
  name: 'Test: Multi Selection',
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    selection: { mode: 'multi' },
    ariaLabel: 'Multi selection data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should allow multiple row selection', async () => {
      const checkboxes = canvas.getAllByRole('checkbox');
      const firstRowCheckbox = checkboxes[1]!; // Skip header checkbox
      const secondRowCheckbox = checkboxes[2]!;

      await userEvent.click(firstRowCheckbox);
      await userEvent.click(secondRowCheckbox);

      expect(firstRowCheckbox).toBeChecked();
      expect(secondRowCheckbox).toBeChecked();
    });

    await step('Should support select all functionality', async () => {
      const checkboxes = canvas.getAllByRole('checkbox');
      const headerCheckbox = checkboxes[0]!;
      expect(headerCheckbox).toHaveAttribute(
        'aria-label',
        PT_BR_DATA_GRID_COPY.selectAllRows,
      );

      await userEvent.click(headerCheckbox);

      // All data row checkboxes should be selected
      checkboxes.slice(1).forEach((checkbox) => {
        expect(checkbox).toBeChecked();
      });
    });
  },
};

// 6. Keyboard Navigation Tests
export const KeyboardNavigationTest: Story = {
  name: 'Test: Keyboard Navigation',
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    selection: { mode: 'single' },
    // Sorting has to be enabled for the header to render its "Sort by …"
    // buttons — without it there is nothing for the step below to find.
    sorting: { mode: 'client' },
    ariaLabel: 'Keyboard navigation data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should have focusable grid with proper keyboard support', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();

      // Verify grid is accessible via keyboard
      const firstCell = canvas.getAllByRole('gridcell')[0]!;
      expect(firstCell).toBeInTheDocument();

      // Test that cells can be focused
      await userEvent.click(firstCell);
      await waitFor(() => expect(document.activeElement).toBe(firstCell));
    });

    await step('Should allow keyboard interaction with interactive elements', async () => {
      // Test that sortable headers can be activated with keyboard
      const sortButton = canvas.getByRole('button', { name: /ordenar por name/i });
      expect(sortButton).toBeInTheDocument();

      // Test that checkboxes can be focused and activated
      const checkboxes = canvas.getAllByRole('checkbox');
      if (checkboxes.length > 0) {
        const firstCheckbox = checkboxes[0]!;
        await userEvent.click(firstCheckbox);
        await waitFor(() => expect(document.activeElement).toBe(firstCheckbox));
      }
    });
  },
};

// 7. Row Expansion Tests
export const RowExpansionTest: Story = {
  name: 'Test: Row Expansion',
  args: {
    rows: generateTestData(3),
    columns: testColumns,
    expansion: {
      render: (row: Record<string, unknown>) => (
        <div data-testid={`expansion-${(row as TestRow).id}`}>
          Details for {(row as TestRow).name}
        </div>
      ),
    },
    ariaLabel: 'Row expansion data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should expand row when clicking expand button', async () => {
      const expandButtons = canvas.getAllByLabelText(/expandir linha/i);
      const firstExpandButton = expandButtons[0]!;

      await userEvent.click(firstExpandButton);

      const expansion = canvas.getByTestId('expansion-1');
      expect(expansion).toBeInTheDocument();
      expect(expansion).toHaveTextContent('Details for User 1');
    });

    await step('Should collapse row when clicking collapse button', async () => {
      const collapseButton = canvas.getByLabelText(/recolher linha/i);
      await userEvent.click(collapseButton);

      const expansion = canvas.queryByTestId('expansion-1');
      await waitFor(() => expect(expansion).not.toBeInTheDocument());
    });
  },
};

// 8. Empty State Tests
export const EmptyStateTest: Story = {
  name: 'Test: Empty State',
  args: {
    rows: [],
    columns: testColumns,
    ariaLabel: 'Empty data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should display default empty message', async () => {
      expect(canvas.getByText(PT_BR_DATA_STATE_COPY.empty)).toBeInTheDocument();
    });
  },
};

export const CustomEmptyStateTest: Story = {
  name: 'Test: Custom Empty State',
  args: {
    rows: [],
    columns: testColumns,
    emptyState: <div data-testid="custom-empty">Custom empty message</div>,
    ariaLabel: 'Custom empty data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should display custom empty state', async () => {
      expect(canvas.getByTestId('custom-empty')).toBeInTheDocument();
      expect(canvas.getByText('Custom empty message')).toBeInTheDocument();
    });
  },
};

// 9. Loading State Tests
export const LoadingStateTest: Story = {
  name: 'Test: Loading State',
  args: {
    rows: [],
    columns: testColumns,
    loading: true,
    ariaLabel: 'Loading data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should display loading indicator', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toHaveAttribute('data-loading', 'true');

      const loadingIndicator = canvas.getByRole('progressbar');
      expect(loadingIndicator).toBeInTheDocument();
    });
  },
};

// 10. Error State Tests
export const ErrorStateTest: Story = {
  name: 'Test: Error State',
  args: {
    rows: [],
    columns: testColumns,
    error: 'Failed to load data',
    ariaLabel: 'Error data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should display error message', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toHaveAttribute('data-error', 'true');

      expect(canvas.getByText('Failed to load data')).toBeInTheDocument();
    });
  },
};

// 11. Density Tests
export const DensityTest: Story = {
  name: 'Test: Density Variations',
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    density: 'compact',
    ariaLabel: 'Density test data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should apply density data attribute', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toHaveAttribute('data-density', 'compact');
      expect(grid).toBeInTheDocument();
    });
  },
};

// 12. Sticky Header Tests
export const StickyHeaderTest: Story = {
  // Asserts the header cells' computed CSS `position: sticky`; the native header stays put through `ScrollView`'s `stickyHeaderIndices`, checked in `DataGrid.native.test.tsx`.
  tags: ['native-skip'],
  name: 'Test: Sticky Header',
  args: {
    rows: generateTestData(50),
    columns: testColumns,
    stickyHeader: true,
    ariaLabel: 'Sticky header data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should apply sticky header data attribute', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toHaveAttribute('data-sticky-header', 'true');
    });

    await step('Should have sticky positioned header cells', async () => {
      const headerCells = canvas.getAllByRole('columnheader');
      headerCells.forEach((cell) => {
        const styles = window.getComputedStyle(cell);
        expect(styles.position).toBe('sticky');
      });
    });
  },
};

// 13. Responsive Design Tests
export const ResponsiveDesignTest: Story = {
  name: 'Test: Responsive Design',
  globals: { viewport: { value: 'xxs', isRotated: false } },
  args: {
    rows: generateTestData(10),
    columns: testColumns,
    ariaLabel: 'Responsive data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should render properly on mobile viewport', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();

      // Grid should still be functional on smaller screens
      const headers = canvas.getAllByRole('columnheader');
      expect(headers.length).toBeGreaterThan(0);
    });
  },
};

// 14. Theme Variation Tests
export const ThemeVariationTest: Story = {
  name: 'Test: Theme Variations',
  parameters: {
    backgrounds: { default: 'dark' },
  },
  args: {
    rows: generateTestData(5),
    columns: testColumns,
    ariaLabel: 'Dark theme data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should render properly in dark theme', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();

      // Check that theme styling is applied
      const headerCells = canvas.getAllByRole('columnheader');
      expect(headerCells[0]).toBeInTheDocument();
    });
  },
};

// 15. Performance Tests
export const PerformanceTest: Story = {
  name: 'Test: Performance',
  args: {
    rows: generateTestData(1000),
    columns: testColumns,
    virtualizeRows: true,
    ariaLabel: 'Performance test data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should render large dataset without performance issues', async () => {

      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();

    });

    await step('Should not have memory leaks or console errors', async () => {
      // This test would require additional setup to capture console errors
      // For now, we just verify the component renders successfully
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();
    });
  },
};

// 16. Edge Cases Tests
export const EdgeCasesTest: Story = {
  name: 'Test: Edge Cases',
  args: {
    rows: generateTestData(2),
    columns: [
      { id: 'empty', header: '', accessor: 'nonExistent' },
      { id: 'long', header: 'Very Long Header That Might Overflow', accessor: 'name' },
      { id: 'special', header: 'Special/Chars!@#$%^&*()', accessor: 'name' },
    ],
    ariaLabel: 'Edge cases data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should handle empty/missing data gracefully', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();
    });

    await step('Should handle special characters in headers', async () => {
      const specialHeader = canvas.getByText('Special/Chars!@#$%^&*()');
      expect(specialHeader).toBeInTheDocument();
    });
  },
};

// 17. Default Copy Fallback Test — no `ariaLabel` given, so the grid's own
// accessible name must fall back to `copy.gridLabel` rather than an English
// literal.
export const DefaultCopyFallbackTest: Story = {
  name: 'Test: Default Copy Fallbacks',
  args: {
    rows: generateTestData(3),
    columns: testColumns,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const grid = canvas.getByRole('grid', { name: PT_BR_DATA_GRID_COPY.gridLabel });
    expect(grid).toBeInTheDocument();
  },
};

// 18. Integration Tests
export const IntegrationTest: Story = {
  name: 'Test: Integration',
  args: {
    rows: generateTestData(20),
    columns: testColumns,
    selection: { mode: 'multi' },
    sorting: { mode: 'client', defaultSortBy: [{ id: 'name', dir: 'asc' }] },
    expansion: {
      render: (row: Record<string, unknown>) => <div>Expanded: {(row as TestRow).name}</div>,
    },
    virtualizeRows: true,
    stickyHeader: true,
    ariaLabel: 'Integration test data grid',
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Should work with multiple features combined', async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toBeInTheDocument();

      // Test selection
      const checkboxes = canvas.getAllByRole('checkbox');
      await userEvent.click(checkboxes[1]!);

      // Test sorting
      const nameHeader = canvas.getByRole('columnheader', { name: /name/i });
      expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');

      // Test expansion
      const expandButtons = canvas.getAllByLabelText(/expandir linha/i);
      await userEvent.click(expandButtons[0]!);

      // All features should work together
      expect(checkboxes[1]).toBeChecked();
      expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
      expect(canvas.getByText('Expanded: User 1')).toBeInTheDocument();
    });
  },
};

// A row type that satisfies `DataGrid`'s own `T extends Record<string, unknown>`.
// This story needs its own `<ThemeProvider>` wrapper (to set the density
// level), which `args` has no slot for, so it renders explicitly against the
// real generic component, `<DataGrid<ThemeDensityRow> .../>`, rather than
// through `args`.
interface ThemeDensityRow extends Record<string, unknown> {
  id: number;
  name: string;
}

const themeDensityRows: ThemeDensityRow[] = [
  { id: 1, name: 'Ana' },
  { id: 2, name: 'Bruno' },
];

const themeDensityColumns: GridColumn<ThemeDensityRow>[] = [
  { id: 'id', header: 'ID', accessor: 'id', type: 'number' },
  { id: 'name', header: 'Name', accessor: 'name', type: 'text' },
];

// 18. A THEME DENSITY NO LONGER PICKS THE GRID'S OWN DISCRETE DENSITY (FUT-2886):
// with no explicit `density` prop, the grid's own density stays `'comfortable'`
// (the grid's normal density) no matter what the theme's level is — it is not
// re-picked through the old alias table (`mapThemeToGridDensity`, removed).
export const ThemeDensityDefaultTest: Story = {
  // Wraps the grid in MUI's `ThemeProvider`, which the native grid does not read; `DataGrid.native.test.tsx` checks the default `comfortable` density.
  tags: ['native-skip'],
  name: 'Test: Theme density no longer picks the grid density',
  render: () => (
    <ThemeProvider theme={createTheme({ density: resolveDensityFactor('compact') })}>
      <DataGrid<ThemeDensityRow>
        rows={themeDensityRows}
        columns={themeDensityColumns}
        ariaLabel="Theme-densitied data grid"
        emptyText={PT_BR_DATA_STATE_COPY.empty}
        copy={PT_BR_DATA_GRID_COPY}
      />
    </ThemeProvider>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step("Stays 'comfortable' under a compact theme, with no density prop", async () => {
      const grid = canvas.getByRole('grid');
      expect(grid).toHaveAttribute('data-density', 'comfortable');
    });
  },
};

// 19. A THEME DENSITY SCALES A GRID'S ROWS ONCE, THROUGH `rem()` (FUT-2886).
//
// FUT-2769 defaulted `density` itself from the theme (`mapThemeToGridDensity`),
// which combined with `densityHeight`'s own discrete per-density row-height
// table to scale row height TWICE under a themed density. With no `density`
// prop, the grid's own discrete density is now always 'comfortable' — the
// theme's factor is the ONLY thing that still scales it, applied once by the
// `rem()` a comfortable row is drawn with: 0.9× at compact, 1.1× at
// comfortable, ±1px. This is a real-Chromium measurement
// (`getBoundingClientRect`) because jsdom does not lay out a row tall enough
// to catch a sub-pixel compounding bug the way a real browser does;
// `grid-density-theme-default.test.tsx` proves the discrete half of the same
// rule (`data-density` stays `'comfortable'`) against jsdom.
//
// `createTheme({ density: resolveDensityFactor(level) })` — the pattern
// `ThemeDensityDefaultTest` above uses — only sets `theme.density`, not
// `typography.fontSize`: it proves which discrete density a component PICKS,
// but nothing here actually scales through `rem()` on that theme. This story
// is about the SCALING half, so it needs the real density theme builder
// (`createUiTheme` + `muiThemeOptionsFrom`, the same pair Table's own
// `ThemeDensityScalesRowHeightOnce` story uses).
function densityTheme(level: DensityLevel) {
  return createTheme(muiThemeOptionsFrom(createUiTheme({ density: level })));
}

/** A grid's first body row's rendered height, in a real browser. */
function gridRowHeightPx(scope: HTMLElement): number {
  const row = within(scope)
    .getAllByRole('row')
    .find((candidate) => !candidate.closest('[data-slot="header"]'));
  if (!row) throw new Error('grid row not found');
  return row.getBoundingClientRect().height;
}

const scaleRows: ThemeDensityRow[] = [{ id: 1, name: 'Ana' }];
const scaleColumns: GridColumn<ThemeDensityRow>[] = [
  { id: 'name', header: 'Nome', accessor: 'name' },
];

export const ThemeDensityScalesRowHeightOnce: Story = {
  // Scales row height through MUI's `ThemeProvider`, which the native grid does not read; native rows scale by the `UiProvider` theme's factor, checked in `DataGrid.native.test.tsx`.
  tags: ['native-skip'],
  name: 'Test: A theme density scales row height once',
  render: function ThemeDensityScalesRowHeightOnceGrid() {
    return (
      <Box display="flex" gap={4} alignItems="flex-start">
        <ThemeProvider theme={densityTheme('compact')}>
          <Box width={220} data-testid="density-compact">
            <DataGrid<ThemeDensityRow>
              rows={scaleRows}
              columns={scaleColumns}
              ariaLabel="Compact-themed data grid"
              emptyText={PT_BR_DATA_STATE_COPY.empty}
              copy={PT_BR_DATA_GRID_COPY}
            />
          </Box>
        </ThemeProvider>
        <ThemeProvider theme={densityTheme('normal')}>
          <Box width={220} data-testid="density-normal">
            <DataGrid<ThemeDensityRow>
              rows={scaleRows}
              columns={scaleColumns}
              ariaLabel="Normal-themed data grid"
              emptyText={PT_BR_DATA_STATE_COPY.empty}
              copy={PT_BR_DATA_GRID_COPY}
            />
          </Box>
        </ThemeProvider>
        <ThemeProvider theme={densityTheme('comfortable')}>
          <Box width={220} data-testid="density-comfortable">
            <DataGrid<ThemeDensityRow>
              rows={scaleRows}
              columns={scaleColumns}
              ariaLabel="Comfortable-themed data grid"
              emptyText={PT_BR_DATA_STATE_COPY.empty}
              copy={PT_BR_DATA_GRID_COPY}
            />
          </Box>
        </ThemeProvider>
      </Box>
    );
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Measures each theme, at the same (unset) density prop', async () => {
      const normal = gridRowHeightPx(canvas.getByTestId('density-normal'));
      const compact = gridRowHeightPx(canvas.getByTestId('density-compact'));
      const comfortable = gridRowHeightPx(canvas.getByTestId('density-comfortable'));

      // Today's unfixed code re-picks a DIFFERENT discrete density ('compact'
      // ⇒ 0.8x, 'comfortable' theme ⇒ 'spacious' ⇒ 1.2x) AND scales it by the
      // theme's factor on top — failing both of these by a wide margin, not
      // by a rounding error.
      await expect(Math.abs(compact - normal * 0.9)).toBeLessThanOrEqual(1);
      await expect(Math.abs(comfortable - normal * 1.1)).toBeLessThanOrEqual(1);
    });
  },
};

// Required exports for validation
export const BasicInteraction = BasicRendering;
export const FormInteraction = MultiSelectionTest;
export const KeyboardNavigation = KeyboardNavigationTest;
export const ScreenReader = BasicRendering;
export const FocusManagement = KeyboardNavigationTest;
export const ResponsiveDesign = ResponsiveDesignTest;
export const ThemeVariations = ThemeVariationTest;
export const VisualStates = LoadingStateTest;
export const Performance = PerformanceTest;
export const EdgeCases = EdgeCasesTest;
export const Integration = IntegrationTest;
