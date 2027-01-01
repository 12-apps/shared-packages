import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxButton } from './BoxButton';
import { Alert } from '../../data-display/Alert';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxButton> = {
  title: 'Layout/BoxButton',
  component: BoxButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  // The browser draws its own controls for a light page unless the page says otherwise, as a dark host does.
  decorators: [(Story, { globals }) => <div style={{ colorScheme: globals.theme === 'dark' ? 'dark' : 'light' }}><Story /></div>],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** With no props it is the browser's own button (on native, a bare pressable). */
export const NoLookOfItsOwn: Story = {
  render: () => (
    <BoxButton type="button">
      <Text>Save</Text>
    </BoxButton>
  ),
};

function DaysDemo() {
  const [on, setOn] = React.useState('Tue');
  return (
    <Box direction="row" gap={1} wrap>
      {['Mon', 'Tue', 'Wed', 'Thu'].map((day) => (
        <BoxButton
          key={day}
          type="button"
          aria-pressed={on === day}
          disabled={day === 'Thu'}
          onClick={() => setOn(day)}
          px={2}
          py={1}
          radius="md"
          bordered
          borderColor={on === day ? 'primary' : 'divider'}
          bg={on === day ? 'selected' : 'paper'}
          opacity={day === 'Thu' ? 0.5 : undefined}
          focusRing={{ width: 2 }}
        >
          <Text weight={on === day ? 'bold' : 'normal'}>{day}</Text>
        </BoxButton>
      ))}
    </Box>
  );
}

/** The look is the caller's, by `Box`'s props: a chosen, a plain and a disabled toggle. */
export const DrawnByTheBoxProps: Story = { render: () => <DaysDemo /> };

/**
 * `hover="shade"`: the whole button is dimmed under the pointer (`brightness(0.97)` by day, `1.15`
 * by night), whatever its ground, only where a pointer hovers and never when disabled. Native draws
 * nothing for it (FUT-9157).
 *
 * Measured in the default theme under the shade, light / dark (the filter scales the ink and the
 * ground together): neutral on `raised` 15.31 / 18.42, success `onTint` on `soft-success` 6.95 / 10.39.
 */
export const HoverShade: Story = {
  render: () => (
    <Box bg="sunken" p={2} direction="row" gap={1.5} wrap dataTestId="hover-shade">
      <BoxButton type="button" hover="shade" bg="raised" bordered borderColor="on-sunken" radius="md" px={2} py={1.5} dataTestId="shade-raised">
        <Text>Mesa 4</Text>
      </BoxButton>
      <BoxButton type="button" hover="shade" bg="soft-success" bordered borderStyle="dashed" borderColor="success" radius="md" px={2} py={1.5} dataTestId="shade-soft-success">
        <Text color="success" ink="onTint" weight="semibold">Livre</Text>
      </BoxButton>
      <BoxButton type="button" hover="shade" bg="transparent" bordered borderStyle="dashed" borderColor="text-disabled" radius="md" px={2} py={1.5} dataTestId="shade-dashed">
        <Text>Desligada</Text>
      </BoxButton>
      <BoxButton type="button" hover="shade" disabled bg="raised" bordered borderColor="on-sunken" radius="md" px={2} py={1.5} dataTestId="shade-disabled">
        <Text>Sem ação</Text>
      </BoxButton>
    </Box>
  ),
};

/** `bordered borderWidth={0}`: the browser's own button border taken off, for a press that is only its words. Native has none to take. */
export const NoBorder: Story = {
  render: () => (
    <Box p={2} direction="row" gap={2} align="center">
      <BoxButton type="button" bordered borderWidth={0} bg="transparent" px={1} dataTestId="no-border">
        <Text>Mostrar</Text>
      </BoxButton>
      <BoxButton type="button" bordered bg="transparent" px={1} dataTestId="with-border">
        <Text>Mostrar</Text>
      </BoxButton>
    </Box>
  ),
};

/** `appearance="link"`: a press that reads as a link in the words around it. */
export const AsALink: Story = {
  render: () => (
    <Alert variant="warning" animate={false} description="O fuso da loja não é conhecido.">
      <BoxButton type="button" appearance="link" alignSelf="start">Abrir o fuso</BoxButton>
    </Alert>
  ),
};
