import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { BaseCard } from './base-card.native';
import { DataViewsCopyProvider } from './data-views-copy-context';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';

/** The native Grade tile: its surface, selection, emphasis and states, on the native Box. */
const meta: Meta<typeof BaseCard> = {
  title: 'Data Display/DataViews/BaseCard/Native',
  component: BaseCard,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
  decorators: [
    // The screen's own ground: `selected` is a translucent fill, as on the web, so the
    // tile is read over the theme's page colour, not the bare canvas.
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <Box bg="default" p={1}>
          <Story />
        </Box>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

/** A body a host would hand in: a price, struck by its owner on a cancelled record. */
function Price({ value, struck }: { value: string; struck?: boolean }): React.JSX.Element {
  return (
    <Text weight="bold" strikethrough={struck}>
      {value}
    </Text>
  );
}

/** One of each: plain, selected, attention, new, cancelled and disabled. */
function Gallery(): React.JSX.Element {
  const [selected, setSelected] = React.useState<Record<string, boolean>>({ selecionado: true });
  const toggle = (id: string) => () => setSelected((s) => ({ ...s, [id]: !s[id] }));
  const card = (id: string, title: string, extra: Partial<React.ComponentProps<typeof BaseCard>> = {}) => (
    <Box>
      <BaseCard
        testId={`card-${id}`}
        title={title}
        subtitle="Padaria"
        selectable
        selected={selected[id] ?? false}
        onToggleSelect={toggle(id)}
        onClick={() => {}}
        {...extra}
      >
        <Price value="R$ 12,50" struck={extra.state === 'cancelled'} />
      </BaseCard>
    </Box>
  );
  // One column, as the web's Grade lays out below `sm`: a phone shows a tile per row.
  return (
    <Box gap={1.5} maxWidth={360}>
      {card('plain', 'Pão de queijo')}
      {card('selecionado', 'Croissant')}
      {card('atencao', 'Bolo de fubá', { emphasis: 'attention', color: 'warning' })}
      {card('novo', 'Sonho', { emphasis: 'new' })}
      {card('cancelado', 'Baguete', { state: 'cancelled' })}
      {card('inativo', 'Broa', { state: 'disabled' })}
    </Box>
  );
}

export const States: Story = {
  render: () => <Gallery />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('card-selecionado-checkbox')).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(canvas.getByTestId('card-plain-checkbox'));
    await expect(canvas.getByTestId('card-plain-checkbox')).toHaveAttribute('aria-checked', 'true');
  },
};

/** The same tile at scale 1 and 2, stacked so both fit a phone: padding, type and the corner controls grow together. */
export const Scaled: Story = {
  render: () => (
    <Box gap={1.5} align="start" maxWidth={560}>
      <Box width={140}>
        <BaseCard testId="card-1x" title="Pão" subtitle="1×" selectable onToggleSelect={() => {}} menu={<Text>⋮</Text>} />
      </Box>
      <Box width={280}>
        <BaseCard testId="card-2x" title="Pão" subtitle="2×" scale={2} selectable onToggleSelect={() => {}} menu={<Text>⋮</Text>} />
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('card-2x-menu')).toBeInTheDocument();
  },
};
