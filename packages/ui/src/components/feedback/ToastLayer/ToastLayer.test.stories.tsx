import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { ToastCard } from './ToastCard';
import { ToastFrame, ToastLane, ToastLayer } from './ToastLayer';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';

const onAction = fn();
const onClose = fn();
const onPage = fn();
const noop = () => {};

const meta: Meta<typeof ToastLayer> = {
  title: 'Feedback/ToastLayer/Tests',
  component: ToastLayer,
  parameters: { layout: 'fullscreen' },
  tags: ['test'],
  render: () => (
    <Box height={480} justify="end" p={2}>
      <Button onClick={onPage}>Na página</Button>
      <ToastLayer>
        <ToastLane>
          <ToastFrame role="status" onPause={noop} onResume={noop}>
            <ToastCard message="Item removido" severity="neutral" actions={[{ label: 'Desfazer' }]} dismissible dismissLabel="Fechar aviso" onAction={onAction} onClose={onClose} />
          </ToastFrame>
        </ToastLane>
      </ToastLayer>
    </Box>
  ),
  beforeEach: () => {
    [onAction, onClose, onPage].forEach((spy) => spy.mockClear());
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The action and the close button answer, by name. */
export const CardAnswersItsButtons: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('button', { name: 'Desfazer' }));
    await expect(onAction).toHaveBeenCalledTimes(1);
    await userEvent.click(page.getByRole('button', { name: 'Fechar aviso' }));
    await expect(onClose).toHaveBeenCalledTimes(1);
  },
};

/** The layer covers the page and takes no click but the card's. */
export const PageUnderItIsPressed: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByRole('button', { name: 'Na página' }));
    await expect(onPage).toHaveBeenCalledTimes(1);
  },
};
