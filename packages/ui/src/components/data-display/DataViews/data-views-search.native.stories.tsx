import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { drawnGround } from './__stories__/drawn-ground';
import { DataViewsCopyProvider } from './data-views-copy-context';
import { NumberBoundInput } from './data-views-number-input.native';
import { QuickChip, QuickRail, QuickRow } from './data-views-quick-chip.native';
import type { QuickFilterConfig } from './data-views-quick-types';
import { CollapsedSearch, InlineKeyword } from './data-views-search.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { getContrastRatio } from '../../../tokens/color';
import { Box } from '../../layout/Box/Box.native';

/** The native toolbar pieces of DataViews: the keyword box, the magnifier, the quick filters and a numeric range. */
const meta: Meta<typeof InlineKeyword> = {
  title: 'Data Display/DataViews/Toolbar/Native',
  component: InlineKeyword,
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

const QUICK: QuickFilterConfig[] = [
  { id: 'late', label: 'Atrasados', fieldId: 'status', value: 'late', count: 12, tone: 'error' },
  { id: 'today', label: 'Para hoje', fieldId: 'due', value: 'today', count: 4, tone: 'warning' },
  { id: 'paid', label: 'Pagos', fieldId: 'status', value: 'paid', count: 214 },
];

/** A toolbar as a native list screen draws it: the box, the chips, a range and the magnifier with a search applied. */
function ToolbarDemo(): React.JSX.Element {
  const [term, setTerm] = React.useState('');
  const [on, setOn] = React.useState<string[]>(['late']);
  const [min, setMin] = React.useState<number | undefined>(50);
  const [max, setMax] = React.useState<number | undefined>(undefined);
  const toggle = (id: string): void => setOn((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  return (
    <Box gap={1.5} maxWidth={480}>
      <Box direction="row" align="center" gap={1}>
        <InlineKeyword value={term} onChange={setTerm} testId="busca" />
        <CollapsedSearch active onOpen={() => undefined} testId="lupa" />
      </Box>
      <QuickRail testId="pedidos-quick-rail">
        {QUICK.map((quick) => (
          <QuickChip key={quick.id} quick={quick} active={on.includes(quick.id)} onToggle={() => toggle(quick.id)} testIdPrefix="pedidos" />
        ))}
      </QuickRail>
      <Box bg="paper" bordered radius="md" p={1}>
        {QUICK.map((quick) => (
          <QuickRow key={quick.id} quick={quick} active={on.includes(quick.id)} onToggle={() => toggle(quick.id)} testIdPrefix="pedidos" />
        ))}
      </Box>
      <Box direction="row" gap={1}>
        <NumberBoundInput label="Mínimo" value={min} unit="R$" onChange={setMin} testId="min" />
        <NumberBoundInput label="Máximo" value={max} unit="R$" onChange={setMax} testId="max" />
      </Box>
    </Box>
  );
}

/** Every piece at rest and on: one chip pressed, a search applied behind the magnifier. */
export const Toolbar: Story = {
  render: () => <ToolbarDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('pedidos-quick-late')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(canvas.getByTestId('pedidos-quick-paid'));
    await expect(canvas.getByTestId('pedidos-quick-paid')).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByTestId('pedidos-more-quick-paid')).toHaveAttribute('aria-checked', 'true');
    await expect(canvas.getByTestId('lupa-dot')).toBeInTheDocument();
    // The on "Mais" row's label holds 4.5:1 on the ground it is drawn on (FUT-9056).
    const label = within(canvas.getByTestId('pedidos-more-quick-late')).getByText('Atrasados');
    await expect(getContrastRatio(getComputedStyle(label).color, drawnGround(label))).toBeGreaterThanOrEqual(4.5);
  },
};

/** The keyword box holding a term: the X shows. */
export const WithTerm: Story = {
  render: () => <InlineKeyword value="maria" onChange={() => undefined} testId="busca" />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('busca-clear')).toBeInTheDocument();
  },
};
