import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { ToastCard, ToastNote, ToastSurface } from './ToastCard';
import { InverseTheme } from './toast-inverse';
import { ToastFrame, ToastLane, ToastLayer, ToastSlot, ToastSlotContent } from './ToastLayer';
import type { ToastCardProps, ToastSlotHandle } from './ToastLayer.types';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const noop = () => {};

/** A framed card, with the words a host would give it. */
const Notice = (card: Partial<ToastCardProps>) => (
  <ToastFrame role="status" onPause={noop} onResume={noop}>
    <ToastCard message="Pedido salvo" severity="success" actions={[]} dismissible dismissLabel="Fechar aviso" onAction={noop} onClose={noop} {...card} />
  </ToastFrame>
);

const meta: Meta<typeof ToastLayer> = {
  title: 'Feedback/ToastLayer',
  component: ToastLayer,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
  args: { edge: 'top' },
  decorators: [
    (Story) => (
      <Box height={480}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Every severity in the top column, newest first, and the line that counts the rest. */
export const Default: Story = {
  render: (args) => (
    <ToastLayer {...args}>
      <ToastLane>
        <Notice />
        <Notice severity="info" message="Novo pedido na fila" title="Mesa 4" />
        <Notice severity="warning" message="Impressora sem papel" />
        <Notice severity="error" message="Não foi possível salvar" actions={[{ label: 'Tentar de novo' }]} />
        <Notice severity="loading" message="Enviando" dismissible={false} />
        <Notice severity="neutral" message="Item removido" actions={[{ label: 'Desfazer' }]} />
      </ToastLane>
      <ToastNote>+2 avisos</ToastNote>
    </ToastLayer>
  ),
};

/** The bottom lane, above a bar 56 high. */
export const BottomLane: Story = {
  args: { edge: 'bottom', offset: 56 },
  render: (args) => (
    <ToastLayer {...args}>
      <ToastLane>
        <Notice severity="neutral" message="Item removido" actions={[{ label: 'Desfazer' }]} />
      </ToastLane>
    </ToastLayer>
  ),
};

/** Under a card, a surface as wide as its content: `alignSelf` says where it stands across the column. */
export const Placed: Story = {
  render: (args) => (
    <ToastLayer {...args}>
      <ToastLane>
        <Notice severity="error" message="Não foi possível salvar" />
      </ToastLane>
      {(['start', 'center', 'end'] as const).map((alignSelf) => (
        <ToastSurface key={alignSelf} alignSelf={alignSelf} testId={`placed-${alignSelf}`}>
          <Box px={1.5} py={0.5}>
            <Text variant="caption">{`Ver mais 2 avisos (${alignSelf})`}</Text>
          </Box>
        </ToastSurface>
      ))}
    </ToastLayer>
  ),
};

/** The surface alone, with a body of its own. */
export const OwnBody: Story = {
  render: (args) => (
    <ToastLayer {...args}>
      <ToastSurface>
        <Box p={2}>
          <Text weight="bold">Mesa 12 chamou</Text>
          <Text variant="caption">há 2 minutos</Text>
        </Box>
      </ToastSurface>
    </ToastLayer>
  ),
};

/** A slot in the lane, filled from outside the layer. */
const Filled = () => {
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  return (
    <>
      <ToastLayer>
        <ToastLane>
          <ToastSlot onReady={setSlot} testId="toast-slot" />
        </ToastLane>
      </ToastLayer>
      {slot ? (
        <ToastSlotContent into={slot}>
          <Notice severity="info" message="Novo pedido na fila" />
        </ToastSlotContent>
      ) : null}
    </>
  );
};

export const Slot: Story = { render: () => <Filled /> };

/** The inverse palette with no card: every word and button inside reads on the turned ground. */
export const Inverse: Story = {
  render: () => (
    <InverseTheme>
      <Box p={2} bgcolor="background.default">
        <Text weight="bold">Mesa 12 chamou</Text>
        <Text variant="caption">há 2 minutos</Text>
        <Button variant="outline">Ver mesa</Button>
      </Box>
    </InverseTheme>
  ),
};
