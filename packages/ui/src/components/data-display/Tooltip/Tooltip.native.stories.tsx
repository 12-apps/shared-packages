import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { useWindowDimensions } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Tooltip } from './Tooltip.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** The native tooltip: its triggers, its looks, long text and the window's edges. */
const meta: Meta<typeof Tooltip> = {
  title: 'Overlays/Tooltip/Native',
  component: Tooltip,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Tooltip'],
  decorators: [
    (Story) => (
      <PortalHost>
        <Story />
      </PortalHost>
    ),
  ],
};

export default meta;
type Story = StoryObj;

const HINT = 'Mesa sem pedidos em aberto';
const LONG =
  'Esta mesa não pode ser impressa porque ainda não há nenhum pedido lançado nela. Lance um pedido e tente de novo.';

const open = async (testId: string, canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(canvasElement).getByTestId(`${testId}-trigger`));
  return within(document.body).findByTestId(`${testId}-content`);
};

/** A row that cannot be pressed opens on a tap and closes on the next; a button keeps its own tap. */
export const Triggers: Story = {
  render: () => (
    <Box p={2}>
      <Stack spacing={2}>
        <Tooltip title={HINT} dataTestId="row">
          <Box p={1}>
            <Text color="text.secondary">Imprimir a conta da mesa 4</Text>
          </Box>
        </Tooltip>
        <Tooltip title="Fecha a conta da mesa" dataTestId="button">
          <Button onClick={() => undefined}>Fechar conta</Button>
        </Tooltip>
        <Tooltip title={LONG} dataTestId="disabled">
          <Button disabled>Imprimir</Button>
        </Tooltip>
      </Stack>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const bubble = await open('row', canvasElement);
    await expect(bubble).toHaveTextContent(HINT);
    await userEvent.click(within(canvasElement).getByTestId('row-trigger'));
    await waitFor(() => expect(within(document.body).queryByTestId('row-content')).toBeNull());
  },
};

/** The three looks and the three sizes, one open at a time. */
export const Looks: Story = {
  render: () => (
    <Box p={2}>
      <Stack spacing={2}>
        {(['default', 'dark', 'light'] as const).map((variant) => (
          <Tooltip key={variant} title={HINT} variant={variant} dataTestId={variant}>
            <Box p={1}>
              <Text>{`Aparência ${variant}`}</Text>
            </Box>
          </Tooltip>
        ))}
        {(['sm', 'md', 'lg'] as const).map((size) => (
          <Tooltip key={size} title={HINT} size={size} dataTestId={size}>
            <Box p={1}>
              <Text>{`Tamanho ${size}`}</Text>
            </Box>
          </Tooltip>
        ))}
      </Stack>
    </Box>
  ),
};

const CORNERS = [
  { name: 'top-left', label: 'Alto esquerda', at: { top: 8, left: 8 } },
  { name: 'top-right', label: 'Alto direita', at: { top: 8, right: 8 } },
  { name: 'bottom-left', label: 'Baixo esquerda', at: { bottom: 8, left: 8 } },
  { name: 'bottom-right', label: 'Baixo direita', at: { bottom: 8, right: 8 } },
] as const;

/** A screen the size of the window, so a corner of it is a corner of the window. */
function Corners(): React.JSX.Element {
  return (
    <Box height={useWindowDimensions().height}>
      {CORNERS.map(({ name, label, at }) => (
        <Box key={name} position="absolute" {...at}>
          <Tooltip title={LONG} dataTestId={name}>
            <Box p={1}>
              <Text>{label}</Text>
            </Box>
          </Tooltip>
        </Box>
      ))}
    </Box>
  );
}

/** Long text wraps and the bubble stays inside the window from every corner. */
export const NearEachEdge: Story = {
  render: () => <Corners />,
  play: async ({ canvasElement }) => {
    for (const { name } of CORNERS) {
      const bubble = await open(name, canvasElement);
      await waitFor(() => {
        const box = bubble.getBoundingClientRect();
        expect(box.width).toBeGreaterThan(0);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(window.innerWidth);
        expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
      });
    }
  },
};
