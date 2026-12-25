import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { DataViewsCopyProvider } from './data-views-copy-context';
import { BoardGlyph, ColumnsGlyph, GridGlyph, ListGlyph, RowsGlyph, TableGlyph } from './data-views-glyphs.native';
import { DataViewsPagination } from './data-views-pagination.native';
import { PinnedSlot } from './data-views-pinned-slot.native';
import { DataViewsScopeTabs } from './data-views-scopes.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { getContrastRatio } from '../../../tokens/color';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The native foundation pieces of DataViews: the layout glyphs, the scope tabs, the pinned record and the pager. */
const meta: Meta<typeof DataViewsScopeTabs> = {
  title: 'Data Display/DataViews/Foundation/Native',
  component: DataViewsScopeTabs,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        {/* The screen's own surface, so the night theme is seen on its paper, not on the white canvas. */}
        <Box bg="paper" p={2}>
          <Story />
        </Box>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

const SCOPES = [
  { id: 'all', label: 'Todas' },
  { id: 'open', label: 'Abertas' },
  { id: 'closing', label: 'Fechando a conta' },
  { id: 'closed', label: 'Fechadas' },
];

/** The first painted ground at or above `node`: what its text is read against. */
function groundOf(node: Element): string {
  for (let at: Element | null = node; at !== null; at = at.parentElement) {
    const ground = getComputedStyle(at).backgroundColor;
    if (ground !== 'transparent' && ground !== 'rgba(0, 0, 0, 0)') return ground;
  }
  return 'rgb(255, 255, 255)';
}

/** The scope tabs as a list of comandas draws them: one selected, counts where the screen has them. */
function ScopesDemo(): React.JSX.Element {
  const [scope, setScope] = React.useState('open');
  return (
    <Box maxWidth={480}>
      <DataViewsScopeTabs scopes={SCOPES} value={scope} counts={{ open: 12, closing: 3 }} onChange={setScope} testIdPrefix="comandas" />
    </Box>
  );
}

export const Scopes: Story = {
  render: () => <ScopesDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('comandas-scope-open')).toHaveAttribute('aria-selected', 'true');
    // The active label on the ground it is drawn on, and the count on its badge, read 4.5:1 or more (FUT-9036).
    const label = within(canvas.getByTestId('comandas-scope-open')).getByText('Abertas');
    const badge = canvas.getByTestId('comandas-scope-count-open');
    await expect(getContrastRatio(getComputedStyle(label).color, groundOf(label))).toBeGreaterThanOrEqual(4.5);
    await expect(getContrastRatio(getComputedStyle(within(badge).getByText('12')).color, groundOf(badge))).toBeGreaterThanOrEqual(4.5);
    await userEvent.click(canvas.getByTestId('comandas-scope-closed'));
    await expect(canvas.getByTestId('comandas-scope-closed')).toHaveAttribute('aria-selected', 'true');
  },
};

/** Every layout glyph, the chosen one in the accent and the rest in the disabled ink. */
export const Glyphs: Story = {
  render: () => (
    <Box direction="row" gap={1.5} align="center">
      <RowsGlyph gap={4} active testID="glyph-rows" />
      <TableGlyph active={false} testID="glyph-table" />
      <ListGlyph active={false} testID="glyph-list" />
      <GridGlyph n={3} active={false} testID="glyph-grid" />
      <ColumnsGlyph n={3} active={false} testID="glyph-columns" />
      <BoardGlyph active={false} testID="glyph-board" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('glyph-rows')).toBeInTheDocument();
  },
};

/** A pinned comanda over a plain one: the accent, the wash and the label on the first only. */
export const Pinned: Story = {
  render: () => (
    <Box gap={1} maxWidth={360}>
      <PinnedSlot pinned label="Fixada" testID="mesa-4">
        <Box bordered radius="md" p={1.5}>
          <Text>Mesa 4 · R$ 182,40</Text>
        </Box>
      </PinnedSlot>
      <PinnedSlot pinned={false} testID="mesa-7">
        <Box bordered radius="md" p={1.5}>
          <Text>Mesa 7 · R$ 56,00</Text>
        </Box>
      </PinnedSlot>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('mesa-4-pinned-label')).toBeInTheDocument();
    await expect(canvas.queryByTestId('mesa-7-pinned-veil')).toBeNull();
  },
};

/** The pager of a server table on its second of five pages. */
function PagerDemo(): React.JSX.Element {
  const [page, setPage] = React.useState(2);
  return <DataViewsPagination c={{ serverMode: true, serverPage: page, serverPageCount: 5, changePage: setPage }} testIdPrefix="comandas" />;
}

export const Pager: Story = {
  render: () => <PagerDemo />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('comandas-pagination')).toBeInTheDocument();
  },
};
