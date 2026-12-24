import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../form/Button';
import { Chart } from './Chart';
import type { ChartProps } from './Chart.types';

type Centre = ChartProps['centerLabel'];

interface Step {
  centerLabel: Centre;
  innerRadius?: number;
  hidden?: boolean;
  fontFamily?: string;
}

/** A donut that a press takes to its next step, all of a step in one commit. */
const Donut = ({ steps }: { steps: Step[] }): React.ReactElement => {
  const [at, setAt] = React.useState(0);
  const { hidden, fontFamily, centerLabel, innerRadius = 70 } = steps[at]!;
  return (
    <div data-testid="donut">
      {steps.length > 1 ? <Button onClick={() => setAt(at + 1)}>Next</Button> : null}
      <div data-testid="around" style={{ display: hidden ? 'none' : 'block', fontFamily, width: 340 }}>
        <Chart
          type="pie"
          data={[
            { name: 'PIX', total: 60 },
            { name: 'Cartão', total: 40 },
          ]}
          series={[{ dataKey: 'total' }]}
          height={300}
          animate={false}
          innerRadius={innerRadius}
          centerLabel={centerLabel}
        />
      </div>
    </div>
  );
};

const Donuts = ({ donuts }: { donuts: Step[][] }): React.ReactElement => (
  <>
    {donuts.map((steps) => (
      <Donut key={JSON.stringify(steps)} steps={steps} />
    ))}
  </>
);

const meta: Meta<typeof Donuts> = {
  title: 'Charts/Chart/Donut centre/Tests',
  component: Donuts,
  parameters: { layout: 'padded' },
  // Reads the web build's SVG. The native centre has its own cases in ChartRound.native.test.tsx.
  tags: ['test', 'component:Chart', 'native-skip'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Each line of a donut's centre: its words, and its width in px as drawn. */
const lines = (donut: HTMLElement) =>
  [...donut.querySelectorAll('svg tspan')].map((line) => ({ words: line.textContent ?? '', width: line.getBoundingClientRect().width }));
const wordsOf = (donut: HTMLElement) => lines(donut).map(({ words }) => words.trim());
/** The width a line has in a hole, with the 1 px of rounding that the chart allows before it cuts a line. */
const room = (radius: number) => radius * 1.7 + 1;

const LONG = 'R$ 1.234.567,89';
const LONGER = 'R$ 3.234.567,89';

/** A half made of spaces is drawn blank, and the other half is drawn. */
export const BlankHalves: Story = {
  args: {
    donuts: [
      [{ centerLabel: ' ' }],
      [{ centerLabel: { label: 'Total', value: ' ' } }],
      [{ centerLabel: { label: '  ', value: 'R$ 100' } }],
      [{ centerLabel: { value: ' ' } }],
    ],
  },
  play: async ({ canvasElement }) => {
    const donuts = await within(canvasElement).findAllByTestId('donut');
    await waitFor(() => expect(donuts.map(wordsOf)).toEqual([[''], ['Total', ''], ['', 'R$ 100'], ['']]), { timeout: 5000 });
  },
};

/** New words given in the commit that hides the chart fit its hole when it is shown. */
export const NewWordsWhileHidden: Story = {
  args: { donuts: [[{ centerLabel: { label: 'Total', value: 'R$ 100' } }, { centerLabel: { label: 'Total', value: LONGER }, hidden: true }, { centerLabel: { label: 'Total', value: LONGER } }]] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const donut = await canvas.findByTestId('donut');
    await waitFor(() => expect(wordsOf(donut)).toEqual(['Total', 'R$ 100']), { timeout: 5000 });
    await userEvent.click(canvas.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(canvas.getByTestId('around')).not.toBeVisible());
    await userEvent.click(canvas.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(wordsOf(donut)).toEqual(['Total', LONGER]));
    await waitFor(() => expect(lines(donut)[1]!.width).toBeGreaterThan(100));
    await expect(lines(donut)[1]!.width).toBeLessThanOrEqual(room(70));
  },
};

/** Words that fit at half their size or more are drawn whole: a total with its last digits cut reads as another. */
export const ScaledAndWhole: Story = {
  args: {
    donuts: [
      [{ centerLabel: { label: 'Total', value: 'R$ 1.234.567.890,12' } }],
      [{ centerLabel: { label: 'Total', value: '1.234 pedidos' }, innerRadius: 50 }],
      [{ centerLabel: { label: 'Total', value: 'R$ 12,34 milhões' }, innerRadius: 60 }],
      [{ centerLabel: { label: '🎉'.repeat(12), value: 'R$ 100' } }],
    ],
  },
  play: async ({ canvasElement }) => {
    const donuts = await within(canvasElement).findAllByTestId('donut');
    await waitFor(
      () => expect(donuts.map(wordsOf)).toEqual([['Total', 'R$ 1.234.567.890,12'], ['Total', '1.234 pedidos'], ['Total', 'R$ 12,34 milhões'], ['🎉'.repeat(12), 'R$ 100']]),
      { timeout: 5000 },
    );
    for (const [i, radius] of [70, 50, 60, 70].entries()) for (const { width } of lines(donuts[i]!)) await expect(width).toBeLessThanOrEqual(room(radius));
  },
};

/** Flags, each of two code points, that start a little further on each time: in one of them the room ends inside a flag. */
const FLAGS = [0, 1, 2, 3].map((before) => 'i'.repeat(before) + '🇧🇷'.repeat(40));

/** Words too long even at half their size are cut between two letters, end in an ellipsis, and stay in the hole. */
export const TooLongIsCut: Story = {
  args: {
    donuts: ['Faturamento bruto de todas as lojas da rede no ano', ...FLAGS].map((centerLabel) => [{ centerLabel }]),
  },
  play: async ({ canvasElement }) => {
    const [words, ...flags] = await within(canvasElement).findAllByTestId('donut');
    await waitFor(() => expect(wordsOf(words!)[0]).toMatch(/^Faturamento bruto.*\S…$/), { timeout: 5000 });
    for (const donut of flags) await waitFor(() => expect(wordsOf(donut)[0]).toMatch(/^i*(🇧🇷)+…$/u));
    for (const donut of [words!, ...flags]) {
      await expect(lines(donut)[0]!.width).toBeLessThanOrEqual(room(70));
      // Cut no shorter than it has to be.
      await expect(lines(donut)[0]!.width).toBeGreaterThan(room(70) - 16);
    }
  },
};

/** The words are measured again when their font changes, by the page's own render or by its style sheet alone. */
export const FontChanges: Story = {
  args: { donuts: [[{ centerLabel: { label: 'Total', value: LONG }, fontFamily: 'sans-serif' }, { centerLabel: { label: 'Total', value: LONG }, fontFamily: 'monospace' }]] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const donut = await canvas.findByTestId('donut');
    const fits = async () => {
      await waitFor(
        () => {
          expect(lines(donut)[1]!.width).toBeLessThanOrEqual(room(70));
          expect(lines(donut)[1]!.width).toBeGreaterThan(room(70) - 5);
        },
        { timeout: 5000 },
      );
      await expect(wordsOf(donut)).toEqual(['Total', LONG]);
    };
    await waitFor(() => expect(lines(donut)).toHaveLength(2), { timeout: 5000 });
    await fits();
    await userEvent.click(canvas.getByRole('button', { name: 'Next' }));
    await fits();
    canvas.getByTestId('around').style.fontFamily = 'sans-serif';
    await fits();
    canvas.getByTestId('around').style.fontFamily = 'monospace';
    await fits();
  },
};

/** Words that the page turns into capitals are measured as capitals, so the ring cuts none, and they stand as before without them. */
export const Capitals: Story = {
  args: { donuts: [[{ centerLabel: { label: 'Faturamento total', value: 'R$ 12.345' }, innerRadius: 50 }]] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const donut = await canvas.findByTestId('donut');
    await waitFor(() => expect(lines(donut)).toHaveLength(2), { timeout: 5000 });
    const label = () => lines(donut)[0]!.width;
    await waitFor(() => expect(label()).toBeLessThanOrEqual(room(50)));
    const first = label();
    canvas.getByTestId('around').style.textTransform = 'uppercase';
    await waitFor(() => expect(label()).toBeLessThanOrEqual(room(50)));
    await expect(label()).toBeGreaterThan(room(50) - 5);
    await expect(wordsOf(donut)).toEqual(['Faturamento total', 'R$ 12.345']);
    canvas.getByTestId('around').style.textTransform = '';
    await waitFor(() => expect(Math.abs(label() - first)).toBeLessThan(0.1));
  },
};
