import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Panel } from './Panel';
import { TillStep } from './Panel.stories.fixture';

const meta: Meta<typeof Panel> = {
  title: 'Layout/Panel/Tests',
  component: Panel,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const rect = (el: HTMLElement) => el.getBoundingClientRect();

/** Wide: the hint shows, the footer is one row with the submit last, and the submit runs onSubmit. */
export const WideKeepsTheHintAndOneRow: Story = {
  render: () => <TillStep width={720} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('panel-hint')).toBeVisible());
    await expect(rect(canvas.getByTestId('panel')).width).toBeLessThanOrEqual(621);
    const back = rect(canvas.getByTestId('panel-back'));
    const submit = rect(canvas.getByTestId('panel-submit'));
    await expect(Math.abs(back.top - submit.top)).toBeLessThanOrEqual(1);
    await expect(back.right).toBeLessThanOrEqual(submit.left);
    await userEvent.click(canvas.getByRole('radio', { name: /Till 2/ }));
    await userEvent.click(canvas.getByTestId('panel-submit'));
    await expect(canvas.getByTestId('panel-sent')).toHaveTextContent('sent r2');
  },
};

/** Narrow: the hint goes, the footer stacks full width with the submit on top. */
export const NarrowDropsTheHintAndStacks: Story = {
  render: () => <TillStep width={360} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('panel-hint')).not.toBeVisible());
    const back = rect(canvas.getByTestId('panel-back'));
    const submit = rect(canvas.getByTestId('panel-submit'));
    await expect(submit.bottom).toBeLessThanOrEqual(back.top + 1);
    await expect(Math.abs(submit.width - back.width)).toBeLessThanOrEqual(1);
  },
};

/** A body taller than the frame scrolls inside it: the footer stays inside the panel's 420px. */
export const LongBodyKeepsTheFooterInView: Story = {
  render: () => <TillStep width={720} rows={12} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const panel = rect(canvas.getByTestId('panel'));
    await expect(panel.height).toBeLessThanOrEqual(421);
    await expect(rect(canvas.getByTestId('panel-footer')).bottom).toBeLessThanOrEqual(panel.bottom + 1);
  },
};
