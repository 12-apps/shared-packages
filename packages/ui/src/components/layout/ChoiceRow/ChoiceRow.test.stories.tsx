import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { ChoiceRow } from './ChoiceRow';
import { Button } from '../../form/Button/Button';
import { Box } from '../Box/Box';

const meta: Meta<typeof ChoiceRow> = {
  title: 'Layout/ChoiceRow/Tests',
  component: ChoiceRow,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:ChoiceRow'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The proof the unit tests cannot give: real labels in a real font, read off
 * the painted boxes, on the web Storybook and on the native one alike.
 */
const LONG = 'Cobrar depois, no balcão';

const Pair = ({ width, second = LONG }: { width: number; second?: string }) => (
  <Box width={width}>
    <ChoiceRow label="Quando cobrar?" dataTestId="row">
      <Button dataTestId="a">Agora</Button>
      <Button dataTestId="b" variant="outline">
        {second}
      </Button>
    </ChoiceRow>
  </Box>
);

const reader = (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  return (id: string) => canvas.getByTestId(id).getBoundingClientRect();
};

type Rect = ReturnType<typeof reader>;

/** Two equal columns, filling the row, one line each. */
async function expectColumns(rect: Rect): Promise<void> {
  await waitFor(() => {
    expect(rect('b').top).toBeCloseTo(rect('a').top, 0);
    expect(rect('b').left).toBeGreaterThan(rect('a').right);
  });
  await expect(rect('a').width).toBeCloseTo(rect('b').width, 0);
  await expect(rect('a').left).toBeCloseTo(rect('row').left, 0);
  await expect(rect('b').right).toBeCloseTo(rect('row').right, 0);
}

/** Stacked in order, each the whole row. */
async function expectStacked(rect: Rect): Promise<void> {
  await waitFor(() => expect(rect('b').top).toBeGreaterThanOrEqual(rect('a').bottom));
  await expect(rect('a').width).toBeCloseTo(rect('row').width, 0);
  await expect(rect('b').width).toBeCloseTo(rect('row').width, 0);
}

export const Fits: Story = {
  name: 'Fits: Two Equal Columns',
  render: () => <Pair width={640} />,
  play: async ({ canvasElement }) => {
    await expectColumns(reader(canvasElement));
    // Native holds the row transparent until its options are measured.
    await waitFor(() => expect(within(canvasElement).getByRole('group', { name: 'Quando cobrar?' })).toBeVisible());
  },
};

export const DoesNotFit: Story = {
  name: 'Does Not Fit: Stacked Whole',
  render: () => <Pair width={260} />,
  play: async ({ canvasElement }) => expectStacked(reader(canvasElement)),
};

function Resizable(): React.JSX.Element {
  const [width, setWidth] = React.useState(640);
  return (
    <Box gap={2}>
      <Button dataTestId="resize" onClick={() => setWidth((now) => (now === 640 ? 260 : 640))}>
        Redimensionar
      </Button>
      <Pair width={width} />
    </Box>
  );
}

export const Resize: Story = {
  name: 'Resize: Follows The Row',
  render: () => <Resizable />,
  play: async ({ canvasElement }) => {
    const rect = reader(canvasElement);
    const press = async () => {
      await userEvent.click(within(canvasElement).getByTestId('resize'));
    };
    await expectColumns(rect);
    await press();
    await expectStacked(rect);
    await press();
    await expectColumns(rect);
  },
};

function Relabelled(): React.JSX.Element {
  const [long, setLong] = React.useState(false);
  return (
    <Box gap={2}>
      <Button dataTestId="relabel" onClick={() => setLong((now) => !now)}>
        Trocar o texto
      </Button>
      <Pair width={320} second={long ? LONG : 'Depois'} />
    </Box>
  );
}

export const ChangedLabel: Story = {
  name: 'Changed Label: Measured Again',
  render: () => <Relabelled />,
  play: async ({ canvasElement }) => {
    const rect = reader(canvasElement);
    const press = async () => {
      await userEvent.click(within(canvasElement).getByTestId('relabel'));
    };
    await expectColumns(rect);
    await press();
    await expectStacked(rect);
    await press();
    await expectColumns(rect);
  },
};

export const LongerThanTheRow: Story = {
  name: 'Longer Than The Row: Wraps In Its Button',
  render: () => <Pair width={200} second="Cobrar depois, no balcão, quando o cliente vier buscar o pedido" />,
  play: async ({ canvasElement }) => {
    const rect = reader(canvasElement);
    await expectStacked(rect);
    await expect(rect('b').height).toBeGreaterThan(rect('a').height + 10);
    const text = document.createRange();
    text.selectNodeContents(within(within(canvasElement).getByTestId('b')).getByText(/quando o cliente/));
    await expect(text.getBoundingClientRect().left).toBeGreaterThanOrEqual(rect('b').left);
    await expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(rect('b').right);
  },
};

const FEW = ['Crédito', 'Débito', 'Pix'];

const GROWTH = [
  { width: 480, labels: FEW },
  { width: 240, labels: FEW },
  { width: 640, labels: [...FEW, 'Dinheiro'] },
  { width: 480, labels: [...FEW, 'Dinheiro na entrega do pedido'] },
];

function Growing(): React.JSX.Element {
  const [step, setStep] = React.useState(0);
  const { width, labels } = GROWTH[step % GROWTH.length] ?? { width: 480, labels: FEW };
  return (
    <Box gap={2}>
      <Button dataTestId="next" onClick={() => setStep((now) => now + 1)}>
        Mudar
      </Button>
      <Box width={width}>
        <ChoiceRow label="Como pagar?" dataTestId="row" oneLineWhenAllFit>
          {labels.map((label, index) => (
            <Button key={label} dataTestId={`option-${index}`}>
              {label}
            </Button>
          ))}
        </ChoiceRow>
      </Box>
    </Box>
  );
}

/** How many of the row's options stand on its first line; any but one or all of them is the broken row. */
const onTheFirstLine = (rect: Rect, count: number): number => {
  const tops = Array.from({ length: count }, (_, index) => rect(`option-${index}`).top);
  return tops.filter((top) => Math.abs(top - (tops[0] ?? 0)) < 1).length;
};

/** Three or four options: all on one line, equal, where all fit; one to a line, whole, where one does not. */
export const OneLineWhenAllFit: Story = {
  name: 'One Line When All Fit: All Or None',
  render: () => <Growing />,
  play: async ({ canvasElement }) => {
    const rect = reader(canvasElement);
    const next = async () => {
      await userEvent.click(within(canvasElement).getByTestId('next'));
    };
    await waitFor(() => expect(onTheFirstLine(rect, 3)).toBe(3));
    await expect(rect('option-2').width).toBeCloseTo(rect('option-0').width, 0);
    await expect(rect('option-2').right).toBeCloseTo(rect('row').right, 0);
    await next();
    await waitFor(() => expect(onTheFirstLine(rect, 3)).toBe(1));
    await expect(rect('option-2').width).toBeCloseTo(rect('row').width, 0);
    await next();
    await waitFor(() => expect(onTheFirstLine(rect, 4)).toBe(4));
    await next();
    await waitFor(() => expect(onTheFirstLine(rect, 4)).toBe(1));
  },
};
