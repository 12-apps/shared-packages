import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { SpecChart } from './SpecChart';

const meta: Meta<typeof SpecChart> = {
  title: 'Charts/Chart/Tests',
  component: SpecChart,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:Chart'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const data = [
  { day: 'Seg', total: 125000 },
  { day: 'Ter', total: 98000 },
];

export const SpecRendersFromSpec: Story = {
  args: {
    spec: {
      type: 'bar',
      title: 'Spec Render',
      xAxis: { key: 'day' },
      series: [{ key: 'total', label: 'Total', color: 'primary' }],
      numberFormat: 'brl',
    },
    data,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('spec-chart')).toBeInTheDocument();
    await expect(canvas.getByText('Spec Render')).toBeInTheDocument();
  },
};

export const SpecDonutCenterLabel: Story = {
  args: {
    spec: {
      type: 'donut',
      xAxis: { key: 'method' },
      series: [{ key: 'total' }],
      centerLabel: { label: 'Total', value: 'R$ 100' },
    },
    data: [
      { method: 'PIX', total: 60 },
      { method: 'Cartão', total: 40 },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('spec-chart')).toBeInTheDocument();
  },
};

/** Where a donut's centre words stand, in px: their width, and how far their middle is from the ring's. */
const placeInHole = (canvasElement: HTMLElement, words: string) => {
  const drawn = [...canvasElement.querySelectorAll('svg tspan, [data-testid$="-centre"] > *')].find(({ textContent }) => textContent === words);
  // The slices are the tall paths; the rest are the legend's and the tooltip's.
  const slices = [...canvasElement.querySelectorAll('svg path')].map((slice) => slice.getBoundingClientRect()).filter(({ height }) => height > 100);
  const text = drawn!.getBoundingClientRect();
  const middle = (least: number[], most: number[]) => (Math.min(...least) + Math.max(...most)) / 2;
  return {
    width: text.width,
    across: Math.abs((text.left + text.right) / 2 - middle(slices.map(({ left }) => left), slices.map(({ right }) => right))),
    down: Math.abs((text.top + text.bottom) / 2 - middle(slices.map(({ top }) => top), slices.map(({ bottom }) => bottom))),
  };
};

/** A donut whose centre holds one half of the pair: the total alone, or its name alone. */
const halfCentre = (centerLabel: { label?: string; value?: string | number }, words: string): Story => ({
  args: {
    spec: { type: 'donut', xAxis: { key: 'method' }, series: [{ key: 'total' }], centerLabel },
    data: [
      { method: 'PIX', total: 60 },
      { method: 'Cartão', total: 40 },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect((await canvas.findAllByText(words)).length).toBeGreaterThan(0);
    await expect(canvas.queryAllByText(/undefined/)).toHaveLength(0);
    // Alone, it stands in the middle of the hole.
    await waitFor(() => expect(placeInHole(canvasElement, words).down).toBeLessThanOrEqual(3), { timeout: 3000 });
  },
});

export const SpecDonutValueAlone: Story = halfCentre({ value: 'R$ 100' }, 'R$ 100');
export const SpecDonutZeroAlone: Story = halfCentre({ value: 0 }, '0');
export const SpecDonutLabelAlone: Story = halfCentre({ label: 'Total' }, 'Total');

const LONG_TOTAL = 'R$ 1.234.567,89';
/** In px, a little less than the hole of a `donut` spec: 134 across at its middle, narrower where two lines stand. */
const HOLE = 120;

/** A total too long for the hole is written smaller: cut by the ring, it would read as another amount. */
const longCentre = (centerLabel: { label?: string; value: string }): Story => ({
  args: {
    spec: { type: 'donut', xAxis: { key: 'method' }, series: [{ key: 'total' }], centerLabel },
    data: [
      { method: 'PIX', total: 60 },
      { method: 'Cartão', total: 40 },
    ],
  },
  play: async ({ canvasElement }) => {
    const place = () => placeInHole(canvasElement, LONG_TOTAL);
    await waitFor(() => expect(place().across).toBeLessThanOrEqual(2), { timeout: 3000 });
    await expect(place().width).toBeLessThanOrEqual(HOLE);
  },
});

export const SpecDonutLongValue: Story = longCentre({ label: 'Total', value: LONG_TOTAL });
export const SpecDonutLongValueAlone: Story = longCentre({ value: LONG_TOTAL });
