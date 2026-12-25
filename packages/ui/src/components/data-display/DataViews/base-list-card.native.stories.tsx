import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { BaseListCard } from './base-list-card.native';
import { DataViewsCopyProvider } from './data-views-copy-context';
import type { ListCardCellConfig } from './list-card-cells.core';
import { ListCardGroup } from './list-card-group.native';
import { Button } from '../../form/Button/index.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';

/** The native "Lista" row and its group: one set of columns for the whole list, and the breaks on the list's own width. */
const meta: Meta<typeof BaseListCard> = {
  title: 'Data Display/DataViews/BaseListCard/Native',
  component: BaseListCard,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
  decorators: [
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

const pixels = (element: HTMLElement): number => element.getBoundingClientRect().width;

/** Comandas of a bakery: a title, two labelled pairs and a total; one opens to its items. */
function Comandas(): React.JSX.Element {
  const [selected, setSelected] = React.useState<Record<string, boolean>>({ c2: true });
  const toggle = (id: string) => () => setSelected((s) => ({ ...s, [id]: !s[id] }));
  const row = (id: string, title: string, mesa: string, itens: string, total: string, extra: Partial<React.ComponentProps<typeof BaseListCard>> = {}) => (
    <BaseListCard
      key={id}
      testId={id}
      title={title}
      subtitle="Salão"
      meta={[
        { label: 'Mesa', value: mesa },
        { label: 'Itens', value: itens },
      ]}
      value={total}
      selectable
      selected={selected[id] ?? false}
      onToggleSelect={toggle(id)}
      onClick={() => {}}
      {...extra}
    />
  );
  return (
    <ListCardGroup metaColumns={2} testID="comandas">
      {row('c1', 'Comanda 12', '4', '3', 'R$ 18,00')}
      {row('c2', 'Comanda 7', '1', '12', 'R$ 1.240,50', { emphasis: 'attention', color: 'warning' })}
      <BaseListCard
        testId="c3"
        title="Comanda 31"
        subtitle="Balcão"
        meta={[
          { label: 'Mesa', value: '—' },
          { label: 'Itens', value: '2' },
        ]}
        value="R$ 9,90"
        selectable
        selected={selected.c3 ?? false}
        onToggleSelect={toggle('c3')}
      >
        <Text>2 × Pão de queijo</Text>
      </BaseListCard>
    </ListCardGroup>
  );
}

/** The value column is one edge down the list: the widest total sets it for every row. */
export const List: Story = {
  render: () => <Comandas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(pixels(canvas.getByTestId('c1-value'))).toBeGreaterThan(0));
    // On a phone-wide canvas the rows stack (the Phone story); on one line the value track is one width down the list.
    if (canvas.queryByTestId('c1-line') != null) {
      await waitFor(() => expect(pixels(canvas.getByTestId('c1-track-6'))).toBe(pixels(canvas.getByTestId('c2-track-6'))));
    }
    await expect(canvas.getByTestId('c2-checkbox')).toHaveAttribute('aria-checked', 'true');
    await expect(canvas.getByTestId('c3-disclose')).toHaveAttribute('aria-expanded', 'false');
    // On a cold load the row can mount again once the list settles (about 30 ms later under reduced motion), so the
    // chevron is looked up afresh at each try and pressed only while the live one is still closed; the opened state
    // can land a frame after the press, which the next try reads before pressing again.
    await waitFor(
      async () => {
        const chevron = canvas.getByTestId('c3-disclose');
        if (chevron.getAttribute('aria-expanded') !== 'true') await userEvent.click(chevron);
        await expect(canvas.getByTestId('c3-disclose')).toHaveAttribute('aria-expanded', 'true');
      },
      { interval: 150 },
    );
    await expect(await canvas.findByTestId('c3-body')).toHaveTextContent('Pão de queijo');
  },
};

const LONG = 'Comanda 48 · Mesa da varanda dos fundos, aniversário da Dona Cida';

/** A title longer than its track: the caption is held to the track and its text ends in an ellipsis on one line, as on the web. */
export const LongTitle: Story = {
  render: () => (
    <Box maxWidth={720}>
      <ListCardGroup metaColumns={2} testID="longas">
        <BaseListCard
          testId="l1"
          title={LONG}
          subtitle="Salão"
          meta={[
            { label: 'Mesa', value: '12' },
            { label: 'Itens', value: '9' },
          ]}
          value="R$ 312,40"
          onClick={() => {}}
        />
      </ListCardGroup>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The row re-mounts once the group is measured (and again when it stacks), so the title is read inside the wait.
    await waitFor(() => {
      const title = canvas.getByText(LONG);
      expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
      expect(getComputedStyle(title).textOverflow).toBe('ellipsis');
    });
    await expect(canvas.getByTestId('l1-value')).toHaveTextContent('R$ 312,40');
  },
};

/** The same list in a phone's width: the meta pairs leave and each row goes two-line, the total under the title. */
export const Phone: Story = {
  render: () => (
    <Box maxWidth={320}>
      <Comandas />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('c1-stacked')).toBeInTheDocument());
    await expect(canvas.getByTestId('c1-value')).toHaveTextContent('R$ 18,00');
    await expect(canvas.queryAllByText('Mesa')).toHaveLength(0);
  },
};

type Produto = { nome: string; estoque: string; preco: string };
const cells: ListCardCellConfig<Produto>[] = [
  { id: 'nome', primary: (row) => row.nome, secondary: () => 'Padaria' },
  { id: 'estoque', primary: (row) => row.estoque, secondary: () => 'em estoque', align: 'end', width: '96px' },
  { id: 'preco', primary: (row) => row.preco, align: 'end', width: '104px', strong: true },
];

/** A list that declares its cells once: every row reads the same config, and the price is the kept cell when stacked. */
export const Cells: Story = {
  render: () => (
    <ListCardGroup cells={cells as unknown as ListCardCellConfig<never>[]} testID="produtos">
      <BaseListCard testId="p1" row={{ nome: 'Pão de queijo', estoque: '120', preco: 'R$ 2,50' }} onClick={() => {}} />
      <BaseListCard testId="p2" row={{ nome: 'Bolo de fubá', estoque: '8', preco: 'R$ 32,00' }} onClick={() => {}} />
    </ListCardGroup>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByTestId('cell-preco')).toHaveLength(2);
    await waitFor(() => expect(pixels(canvas.getByTestId('p1-track-6'))).toBe(104));
  },
};

/** A row on its own is a group of one: no empty gutters before its title, and scale grows type and padding. */
export const Standalone: Story = {
  render: () => (
    <Box gap={1.5} maxWidth={560}>
      <BaseListCard testId="s1" title="Comanda 3" subtitle="1×" value="R$ 40,00" menu={<Text>⋮</Text>} />
      <BaseListCard testId="s2" title="Comanda 3" subtitle="1,5×" value="R$ 40,00" scale={1.5} divider menu={<Text>⋮</Text>} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('s2-menu')).toBeInTheDocument();
    await waitFor(() => expect(pixels(canvas.getByTestId('s1-track-0'))).toBe(0));
  },
};

/** The widest the page got over `ms`, read every frame: a motion that draws past the page's edge widens it. */
const widestPage = (ms: number): Promise<number> =>
  new Promise((resolve) => {
    const start = performance.now();
    let widest = 0;
    const read = (now: number): void => {
      widest = Math.max(widest, document.documentElement.scrollWidth);
      if (now - start < ms) requestAnimationFrame(read);
      else resolve(widest);
    };
    requestAnimationFrame(read);
  });

/** A row with the attention ring and a row that arrives as `new`, each filling the page's width. */
function MotionRows(): React.JSX.Element {
  const [arrivals, setArrivals] = React.useState(0);
  return (
    <Box gap={1}>
      <Button variant="outlined" onClick={() => setArrivals((n) => n + 1)} testID="arrive">
        Chega uma comanda
      </Button>
      <ListCardGroup metaColumns={2} testID="motion">
        <BaseListCard
          testId="ring-row"
          title="Comanda 7"
          subtitle="Salão"
          meta={[{ label: 'Mesa', value: '1' }, { label: 'Itens', value: '12' }]}
          value="R$ 1.240,50"
          emphasis="attention"
          color="warning"
        />
        <BaseListCard
          key={arrivals}
          testId="arrival-row"
          title="Comanda 52"
          subtitle="Balcão"
          meta={[{ label: 'Mesa', value: '—' }, { label: 'Itens', value: '2' }]}
          value="R$ 9,90"
          emphasis="new"
        />
      </ListCardGroup>
    </Box>
  );
}

/**
 * The card's motion stays inside the page: the ring beats inside its own clip and the arrival never grows past the
 * row, so the page is never wider than the window while either runs (on react-native-web at any width).
 */
export const MotionInPage: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => <MotionRows />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('ring-row-ring')).toBeInTheDocument();
    const page = document.documentElement.clientWidth;
    // A beat is 1.6 s and peaks at 70% of it, so 1.8 s of frames hold one peak wherever the play starts.
    await expect(await widestPage(1800)).toBeLessThanOrEqual(page);
    await userEvent.click(canvas.getByTestId('arrive'));
    await expect(await widestPage(400)).toBeLessThanOrEqual(page);
  },
};
