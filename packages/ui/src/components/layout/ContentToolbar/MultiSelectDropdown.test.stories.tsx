import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { MultiSelectDropdownProps } from './ContentToolbar.types';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import {
  DESKTOP,
  PHONE,
  PILL_COPY,
  pickTwoWithoutAiming,
  settled,
  SITUACOES,
  TABLET,
  toggled,
} from './MultiSelectDropdown.stories.data';
import { Box } from '../Box';

/** A pill that names its selection grows with each pick; its open menu stays where it opened. */
const meta: Meta<typeof MultiSelectDropdown> = {
  title: 'Layout/ContentToolbar/Named Pill/Tests',
  component: MultiSelectDropdown,
  tags: ['test', 'component:ContentToolbar'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof MultiSelectDropdown>;

type HeldProps = Partial<MultiSelectDropdownProps> & { picked?: string[] };

function Held({ picked = [], ...props }: HeldProps): React.JSX.Element {
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(() => new Set(picked));
  return (
    <MultiSelectDropdown
      {...PILL_COPY}
      label="Situação"
      layout="pill"
      namesSelection
      {...props}
      options={SITUACOES}
      selected={selected}
      onToggle={(value, checked) => setSelected((now) => toggled(now, value, checked))}
      onClear={() => setSelected(new Set())}
    />
  );
}

/** One pill with room to grow, and one that starts beside the window's right edge. */
const pickAtBothEnds: Story = {
  render: () => (
    <Box p={2} gap={4}>
      <Box direction="row">
        <Held data-testid="inicio" />
      </Box>
      <Box direction="row" justify="end">
        <Box width={150} direction="row">
          <Held data-testid="borda" />
        </Box>
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await pickTwoWithoutAiming(canvasElement, 'inicio');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(canvasElement.ownerDocument.body).queryByText('Limpar')).toBeNull());
    await pickTwoWithoutAiming(canvasElement, 'borda');
  },
};

export const TwoPicksOnAPhone: Story = { ...pickAtBothEnds, parameters: PHONE };
export const TwoPicksOnATablet: Story = { ...pickAtBothEnds, parameters: TABLET };
export const TwoPicksOnADesktop: Story = { ...pickAtBothEnds, parameters: DESKTOP };

/** A pill that counts its selection keeps its menu on its own right edge, as it always did. */
export const ACountingPillsMenuFollowsIt: Story = {
  render: () => (
    <Box p={2} direction="row">
      <Box width={400} />
      <Held data-testid="conta" namesSelection={false} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const pill = body.getByTestId('conta');
    await userEvent.click(pill);
    const row = (): HTMLElement => body.getByText('Em preparo na cozinha');
    await settled(row());
    const before = { row: row().getBoundingClientRect().left, pill: pill.getBoundingClientRect().right };
    await userEvent.click(row());
    await waitFor(() => expect(pill).toHaveTextContent('(1)'));
    await settled(row());
    const grown = pill.getBoundingClientRect().right - before.pill;
    await expect(grown).toBeGreaterThan(4);
    await expect(Math.abs(row().getBoundingClientRect().left - before.row - grown)).toBeLessThan(1);
  },
};

/** In a narrow panel the names shorten on one line inside the pill; a screen reader still gets them all. */
export const NamesShortenOnOneLine: Story = {
  render: () => (
    <Box p={2} gap={2} width={260}>
      <Held data-testid="duas" picked={['espera', 'preparo']} />
      <Held data-testid="tres" picked={['espera', 'preparo', 'entrega']} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const id of ['duas', 'tres']) {
      const pill = canvas.getByTestId(id);
      const text = within(pill).getByText(/^Situação: /);
      const lines = document.createRange();
      lines.selectNodeContents(text);
      const box = pill.getBoundingClientRect();
      const drawn = lines.getBoundingClientRect();
      await expect(drawn.top).toBeGreaterThanOrEqual(box.top);
      await expect(drawn.bottom).toBeLessThanOrEqual(box.bottom);
      await expect(box.right).toBeLessThanOrEqual(260);
      await expect(drawn.width).toBeGreaterThan(text.getBoundingClientRect().width);
    }
    const all = 'Situação: Aguardando pagamento, Em preparo na cozinha';
    await expect(canvas.getByTestId('duas')).toHaveAccessibleName(expect.stringContaining(all));
    await expect(canvas.getByTestId('tres')).toHaveAccessibleName(`${all}, Saiu para entrega`);
  },
};
