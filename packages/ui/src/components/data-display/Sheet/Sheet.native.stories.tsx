import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SHEET_MAX_HEIGHT, SHEET_MAX_WIDTH } from './Sheet.metrics';
import { Sheet } from './Sheet.native';
import type { SheetProps } from './Sheet.types.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/Input.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';

/** The native sheet with one line and with a long list, on each edge and size, with a form, and over another. */
const meta: Meta<typeof Sheet> = {
  title: 'Overlays/Sheet/Native',
  component: Sheet,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Sheet'],
};

export default meta;
type Story = StoryObj;

const LONG =
  'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha antes de confirmar a quantidade com o cliente.';
const LONG_TITLE = 'Observação para a cozinha sobre o preparo do prato principal da mesa compartilhada';

interface OpenableProps extends Omit<SheetProps, 'open' | 'onOpenChange'> {
  name: string;
  /** Starts open, for a story that is a picture of the sheet. */
  shown?: boolean;
}

/** A button and the sheet it opens. */
function Openable({ name, shown = false, children, ...sheet }: OpenableProps): React.JSX.Element {
  const [open, setOpen] = React.useState(shown);
  return (
    <Box p={2}>
      <Button size="sm" onClick={() => setOpen(true)}>
        {name}
      </Button>
      <Sheet closeLabel="Fechar" {...sheet} open={open} onOpenChange={setOpen}>
        {children}
      </Sheet>
    </Box>
  );
}

const lines = (count: number): React.JSX.Element => (
  <Stack gap={2}>
    {Array.from({ length: count }, (_, index) => (
      <Text key={index}>{`${index + 1}. ${LONG}`}</Text>
    ))}
  </Stack>
);

const foot = (
  <Stack direction="row" gap={2} justify="end">
    <Button variant="outline">Cancelar</Button>
    <Button>Salvar</Button>
  </Stack>
);

const body = within(document.body);
const boxOf = async (id: string): Promise<DOMRect> => (await body.findByTestId(id)).getBoundingClientRect();

/** Inside the window, whole, and with nothing to scroll sideways. */
const standsInWindow = async (paper: DOMRect): Promise<void> => {
  await expect(paper.left).toBeGreaterThanOrEqual(0);
  await expect(paper.right).toBeLessThanOrEqual(window.innerWidth + 1);
  await expect(paper.top).toBeGreaterThanOrEqual(0);
  await expect(paper.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
};

export const OneLine: Story = {
  render: () => (
    <Openable name="Abrir" shown title="Observação" dataTestId="line">
      <Text>Vai com o pedido.</Text>
    </Openable>
  ),
  play: async () => {
    const paper = await boxOf('line-paper');
    await standsInWindow(paper);
    // As tall as its header and its line, at the foot of the window.
    const inside = (await boxOf('line-header')).height + (await boxOf('line-content')).height;
    await expect(Math.abs(paper.height - inside)).toBeLessThanOrEqual(1);
    await expect(Math.abs(paper.bottom - window.innerHeight)).toBeLessThanOrEqual(1);
    await expect(paper.width).toBeLessThanOrEqual(SHEET_MAX_WIDTH);
  },
};

export const LongContent: Story = {
  render: () => (
    <Openable name="Abrir" shown title={LONG_TITLE} description="Vai impressa na comanda." footer={foot} dataTestId="long">
      {lines(20)}
    </Openable>
  ),
  play: async () => {
    const paper = await boxOf('long-paper');
    await standsInWindow(paper);
    await expect(paper.height).toBeLessThanOrEqual(SHEET_MAX_HEIGHT.md + 1);
    const content = body.getByTestId('long-content');
    await expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
    await expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth);
    // The close button stays beside the wrapped title.
    const close = body.getByRole('button', { name: 'Fechar' }).getBoundingClientRect();
    await expect(close.right).toBeLessThanOrEqual(paper.right);
    await expect((await boxOf('long-header-title')).right).toBeLessThanOrEqual(close.left);
    // The footer is pinned under the content that scrolls.
    await expect((await boxOf('long-footer')).bottom).toBeLessThanOrEqual(paper.bottom + 1);
  },
};

/** A header and a footer that leave no room for the content: the whole sheet scrolls, and the footer is reached. */
export const TallHeader: Story = {
  render: () => (
    <Openable name="Abrir" shown title={LONG_TITLE} description={`${LONG} ${LONG}`} footer={foot} dataTestId="tall">
      {lines(20)}
    </Openable>
  ),
  play: async () => {
    const paper = await boxOf('tall-paper');
    await standsInWindow(paper);
    // Opening takes the focus into the sheet, and scrolls to it: scroll after that.
    await waitFor(() => expect(body.getByTestId('tall-paper').contains(document.activeElement)).toBe(true));
    body.getByRole('button', { name: 'Salvar' }).scrollIntoView({ block: 'end' });
    await waitFor(async () => {
      const save = body.getByRole('button', { name: 'Salvar' }).getBoundingClientRect();
      await expect(save.bottom).toBeLessThanOrEqual(paper.bottom + 1);
      await expect(save.top).toBeGreaterThanOrEqual(paper.top);
    });
  },
};

export const SideForm: Story = {
  render: () => (
    <Openable name="Abrir" shown position="right" title="Cliente" footer={foot} dataTestId="side">
      <Stack gap={2}>
        <Input label="Nome" fullWidth />
        <Input label="Telefone" fullWidth />
        <Input label="Endereço" fullWidth />
      </Stack>
    </Openable>
  ),
  play: async () => {
    const paper = await boxOf('side-paper');
    await standsInWindow(paper);
    await expect(Math.abs(paper.right - window.innerWidth)).toBeLessThanOrEqual(1);
    await expect(Math.abs(paper.height - window.innerHeight)).toBeLessThanOrEqual(1);
    // The footer is pinned to the foot of the panel, not under the last field.
    await expect(Math.abs((await boxOf('side-footer')).bottom - paper.bottom)).toBeLessThanOrEqual(1);
  },
};

export const EverySize: Story = {
  render: () => (
    <Box p={2} gap={1}>
      {(['bottom', 'right'] as const).map((position) =>
        (['md', 'lg', 'xl'] as const).map((size) => (
          <Openable
            key={`${position}-${size}`}
            name={`${position} ${size}`}
            position={position}
            size={size}
            title={`${position} ${size}`}
            dataTestId={`${position}-${size}`}
          >
            {lines(20)}
          </Openable>
        )),
      )}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const position of ['bottom', 'right']) {
      let before = 0;
      for (const size of ['md', 'lg', 'xl']) {
        await userEvent.click(canvas.getByRole('button', { name: `${position} ${size}` }));
        const paper = await boxOf(`${position}-${size}-paper`);
        await standsInWindow(paper);
        const along = position === 'bottom' ? paper.height : paper.width;
        await expect(along).toBeGreaterThanOrEqual(before);
        before = along;
        await userEvent.click(body.getByRole('button', { name: 'Fechar' }));
        await waitFor(() => expect(body.queryAllByTestId(`${position}-${size}-paper`)).toHaveLength(0));
      }
    }
  },
};

export const FocusGoesInAndBack: Story = {
  render: () => (
    <Openable name="Abrir nota" title="Observação" dataTestId="focus">
      <Input label="Nota" fullWidth />
    </Openable>
  ),
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Abrir nota' });
    await userEvent.click(trigger);
    const paper = await body.findByTestId('focus-paper');
    await waitFor(() => expect(paper.contains(document.activeElement)).toBe(true));
    await userEvent.type(body.getByLabelText('Nota'), 'Sem cebola');
    await expect(body.getByLabelText('Nota')).toHaveValue('Sem cebola');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryAllByTestId('focus-paper')).toHaveLength(0));
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const OneOverAnother: Story = {
  render: () => (
    <Openable name="Abrir pedido" position="right" title="Pedido" dataTestId="under">
      <Openable name="Abrir nota" title="Observação" dataTestId="over">
        <Text>{LONG}</Text>
      </Openable>
    </Openable>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Abrir pedido' }));
    await userEvent.click(await body.findByRole('button', { name: 'Abrir nota' }));
    await standsInWindow(await boxOf('over-paper'));
    // Escape closes the one on top alone.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryAllByTestId('over-paper')).toHaveLength(0));
    await expect(body.getByTestId('under-paper')).toBeVisible();
  },
};
