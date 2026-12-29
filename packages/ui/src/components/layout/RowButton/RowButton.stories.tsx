import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { fn } from 'storybook/test';

import { RowButton } from './RowButton';
import { Icon } from '../../../icons/Icon';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof RowButton> = {
  title: 'Layout/RowButton',
  component: RowButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const InAList: Story = {
  render: () => (
    <Box width={360}>
      {['Kitchen printer', 'Bar printer'].map((name, index) => (
        <RowButton
          key={name}
          aria-label={`Open ${name}`}
          onClick={fn()}
          direction="row"
          align="center"
          gap={1.25}
          py={1.25}
          bordered={index === 0 ? undefined : 'top'}
        >
          <Box grow={1} minWidth={0}>
            <Text weight="semibold">{name}</Text>
            <Text size="sm" color="secondary">Connected 2 minutes ago</Text>
          </Box>
        </RowButton>
      ))}
    </Box>
  ),
};

/** No `aria-label`: the row is named by its content, every word inside it in order (FUT-7256). */
export const NamedByContent: Story = {
  render: () => (
    <Box width={360} bordered radius="md" bg="paper">
      {[['Mesa 4', 'Livre'], ['Varanda 2', 'Ocupada']].map(([name, state], index) => (
        <RowButton key={name} onClick={fn()} direction="row" justify="between" gap={1} px={2} py={1.25} bordered={index === 0 ? undefined : 'top'} dataTestId={`table-${index}`}>
          <Text weight="semibold">{name}</Text>
          <Text size="sm" color="secondary">{state}</Text>
        </RowButton>
      ))}
    </Box>
  ),
};

/** `pressed` and `plain`: cards that toggle and keep their own radius and ground, ringed 2px when on and 3px under the keyboard. */
export const ToggleCards: Story = {
  render: () => <ToggleCardsDemo />,
};

function ToggleCardsDemo() {
  const [on, setOn] = React.useState<string[]>(['Pizza']);
  const toggle = (name: string) => setOn((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  return (
    <Box direction="row" gap={2}>
      {['Pizza', 'Salada', 'Suco'].map((name) => (
        <RowButton
          key={name}
          aria-label={name}
          pressed={on.includes(name)}
          plain
          onClick={() => toggle(name)}
          bg="paper"
          bordered
          radius={14}
          p={2}
          width={140}
          outline={on.includes(name) ? { width: 2 } : undefined}
          focusRing={{ width: 3 }}
          dataTestId={`card-${name}`}
        >
          <Text weight="bold">{name}</Text>
        </RowButton>
      ))}
    </Box>
  );
}


function CurrentRowDemo() {
  const [open, setOpen] = React.useState('Welcome');
  return (
    <Box width={260} bordered radius="md" bg="paper">
      {['Welcome', 'Receipt', 'Password reset'].map((name, index) => (
        <RowButton key={name} aria-label={`Open ${name}`} current={open === name} onClick={() => setOpen(name)}
          bg={open === name ? 'selected' : undefined} bordered={index === 0 ? undefined : 'top'} px={2} py={1.25} dataTestId={`mail-${index}`}>
          <Text weight={open === name ? 'bold' : 'normal'}>{name}</Text>
        </RowButton>
      ))}
    </Box>
  );
}

/** `current`: the row whose detail is open beside the list, told to a screen reader; the ground is the caller's. */
export const CurrentRow: Story = { render: () => <CurrentRowDemo /> };

function RadioRowsDemo() {
  const [chosen, setChosen] = React.useState('Medium');
  return (
    <Box role="radiogroup" aria-label="Size" width={280} gap={1.5}>
      {['Small', 'Medium', 'Large'].map((name) => (
        <RowButton key={name} role="radio" checked={chosen === name} onClick={() => setChosen(name)} plain bg="paper" bordered radius={14} p={2}
          outline={chosen === name ? { width: 2 } : undefined} focusRing={{ width: 3, offset: 4 }} dataTestId={`size-${name}`}>
          <Text weight={chosen === name ? 'bold' : 'normal'}>{name}</Text>
        </RowButton>
      ))}
    </Box>
  );
}

/** `role="radio"` with `checked`: one choice of a named group; the ring is the caller's. */
export const RadioRows: Story = { render: () => <RadioRowsDemo /> };

/** `shadow`: a card that is one button, lifted off the page, beside one with none. */
export const LiftedCards: Story = {
  render: () => (
    <Box direction="row" wrap gap={2} p={2}>
      {(['md', undefined] as const).map((shadow) => (
        <RowButton key={shadow ?? 'none'} shadow={shadow} plain bg="paper" radius="md" p={2} width={160} onClick={() => undefined} dataTestId={`lifted-${shadow ?? 'none'}`}>
          <Text>{shadow === undefined ? 'Flat' : 'Lifted'}</Text>
        </RowButton>
      ))}
    </Box>
  ),
};

/** `cover`: the whole card opens, and the steps under the row are its sibling, never inside the button. */
export const CoveredCard: Story = {
  render: () => (
    <Box position="relative" width={280} bordered radius="md" p={1.25} gap={1}>
      <RowButton cover plain aria-label="Open parcel 12" aria-describedby="parcel-note" onClick={() => undefined} dataTestId="parcel">
        <Text weight="semibold">Parcel 12</Text>
        <Text id="parcel-note" size="sm" color="secondary">Leaves the warehouse today</Text>
      </RowButton>
      <Box inert opacity={1} aria-hidden>
        <Text size="xs">Packed, then on its way</Text>
      </Box>
    </Box>
  ),
};

/** `hover="ink"`: a lone icon that turns primary under the pointer, with no wash. */
export const InkOnHover: Story = {
  render: () => (
    <RowButton plain hover="ink" width="auto" p={0.5} radius="full" aria-label="Search" focusRing={{ width: 2, offset: 2 }} onClick={() => undefined} dataTestId="ink">
      <Icon name="Search" color="inherit" />
    </RowButton>
  ),
};

/** `inline`: the icon stays on the line of the words around it. */
export const InALine: Story = {
  render: () => (
    <Text>
      Look it up{' '}
      <RowButton inline plain hover="ink" width="auto" direction="row" p={0.5} radius="full" aria-label="Search" focusRing={{ width: 2, offset: 2 }} onClick={() => undefined} dataTestId="inline">
        <Icon name="Search" color="inherit" />
      </RowButton>{' '}
      in the list
    </Text>
  ),
};
