import type { Meta, StoryObj } from '@storybook/react-vite';

import { ToastCard, ToastNote, ToastSurface } from './ToastCard';
import { ToastFrame, ToastLane, ToastLayer } from './ToastLayer';
import type { ToastCardProps } from './ToastLayer.types';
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
