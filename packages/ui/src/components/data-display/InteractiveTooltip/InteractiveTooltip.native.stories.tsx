import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { InteractiveTooltip } from './InteractiveTooltip.native';
import type { InteractiveTooltipProps } from './InteractiveTooltip.types.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';

/** The native interactive tooltip, which a press pins: its content, its looks, long text and the window's edges. */
const meta: Meta<typeof InteractiveTooltip> = {
  title: 'Overlays/InteractiveTooltip/Native',
  component: InteractiveTooltip,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:InteractiveTooltip'],
};

export default meta;
type Story = StoryObj;

const LONG =
  'Terça teve 60 erros em 1.247 pedidos. A maior parte veio do pagamento por cartão entre 19h e 20h, quando a operadora ficou fora do ar.';

const body = () => within(document.body);
const open = async (id: string, canvasElement: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(canvasElement).getByTestId(`${id}-trigger`));
  const bubble = await body().findByTestId(`${id}-content`);
  // Placed: before that the panel is drawn out of sight.
  await waitFor(() => expect(bubble.getBoundingClientRect().top).toBeGreaterThan(0));
  return bubble;
};

function Pinned(): React.JSX.Element {
  const [pins, setPins] = React.useState('');
  return (
    <Stack gap={2}>
      <InteractiveTooltip
        dataTestId="pin"
        hoverContent="95,2%"
        pinnedContent="60 erros em 1.247 pedidos"
        onPin={() => setPins(`${pins}+`)}
        onUnpin={() => setPins(`${pins}-`)}
      >
        <Button>Terça</Button>
      </InteractiveTooltip>
      <InteractiveTooltip dataTestId="hint" clickable={false} hoverContent="95,2%" pinnedContent="Nunca aparece">
        <Text>Quarta</Text>
      </InteractiveTooltip>
      <Text testID="pins">{`Avisos: ${pins}`}</Text>
    </Stack>
  );
}

/** A press pins the bubble and the next one unpins it; with `clickable={false}` it shows the hover content. */
export const Pins: Story = {
  render: () => (
    <Box p={2}>
      <Pinned />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(await open('pin', canvasElement)).toHaveTextContent('60 erros em 1.247 pedidos');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(canvasElement).getByTestId('pins')).toHaveTextContent('Avisos: +-'));
    await expect(await open('hint', canvasElement)).toHaveTextContent('95,2%');
    await userEvent.click(body().getByTestId('hint-layer-backdrop'));
    await waitFor(() => expect(body().queryByTestId('hint-content')).toBeNull());
    await expect(within(canvasElement).getByTestId('pins')).toHaveTextContent('Avisos: +-');
  },
};

const LOOKS: [string, Partial<InteractiveTooltipProps>][] = [
  ['Padrão', {}],
  ['Escuro', { variant: 'dark' }],
  ['Claro', { variant: 'light' }],
  ['Vidro', { variant: 'glass' }],
  ['Pequeno', { size: 'sm' }],
  ['Grande', { size: 'lg' }],
  ['Brilho', { glow: true }],
  ['Pulso', { pulse: true }],
];

/** Every variant, size and effect, one open at a time. */
export const Looks: Story = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        {LOOKS.map(([name, props]) => (
          <InteractiveTooltip key={name} testID={name} hoverContent="95,2%" pinnedContent="60 erros em 1.247" {...props}>
            <Button size="sm">{name}</Button>
          </InteractiveTooltip>
        ))}
      </Stack>
    </Box>
  ),
};

/** Long text wraps inside the bubble, which goes over a trigger at the foot of the window. */
export const LongText: Story = {
  render: () => (
    <Box p={1} style={{ minHeight: '100vh' as never, justifyContent: 'space-between' }}>
      {['alto', 'foot'].map((id) => (
        <InteractiveTooltip key={id} dataTestId={id} hoverContent="95,2%" pinnedContent={LONG}>
          <Button size="sm">{id === 'foot' ? 'No pé' : 'No alto'}</Button>
        </InteractiveTooltip>
      ))}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const bubble = await open('foot', canvasElement);
    const trigger = within(canvasElement).getByTestId('foot-trigger').getBoundingClientRect();
    const { left, right, bottom } = bubble.getBoundingClientRect();
    await expect(bottom).toBeLessThanOrEqual(trigger.top);
    await expect(left).toBeGreaterThanOrEqual(15);
    await expect(right).toBeLessThanOrEqual(window.innerWidth - 15);
  },
};
