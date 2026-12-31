import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { ChoiceRow } from './ChoiceRow';
import { Icon } from '../../../icons';
import { Button } from '../../form/Button/Button';
import { Text } from '../../typography/Text/Text';
import { Box } from '../Box/Box';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';

const meta: Meta<typeof ChoiceRow> = {
  title: 'Layout/ChoiceRow',
  component: ChoiceRow,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The options of one question. Two are equal columns when both fit the row on one line, otherwise both stack whole; three or more stack, unless `oneLineWhenAllFit` puts them on one line while all of them fit. The row measures its own space, never the window.',
      },
    },
  },
  tags: ['autodocs', 'component:ChoiceRow'],
  argTypes: {
    label: { control: 'text', description: 'Names the group (the question) for assistive technology' },
    oneLineWhenAllFit: { control: 'boolean', description: 'Three or more share one line of equal columns while all of them fit, and all stack otherwise' },
    mainFirst: { control: 'boolean', description: 'The first option is the main one: last on the line, taking the rest, and on top of the stack' },
    maxWidth: { control: { type: 'number', min: 200, max: 1200, step: 20 }, description: 'Cap of a row of two, in px, or of a longer one under oneLineWhenAllFit; one option stops at half of it' },
    gap: { control: { type: 'number', min: 0, max: 4, step: 0.5 }, description: 'Between the options, in spacing units' },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

const pair = [
  <Button key="yes">Cobrar agora</Button>,
  <Button key="no" variant="outline">
    Cobrar depois
  </Button>,
];

/** Resize the canvas: two equal columns while both labels fit, stacked whole when they do not. */
export const Default: Story = {
  args: { label: 'Quando cobrar?' },
  render: (args) => <ChoiceRow {...args}>{pair}</ChoiceRow>,
};

/** The same two in a narrow pane of a wide screen: the pane's width decides. */
export const NarrowPane: Story = {
  render: (args) => (
    <Box width={200}>
      <ChoiceRow {...args}>{pair}</ChoiceRow>
    </Box>
  ),
};

/** One, two and three options under one cap of 600px: half of it, all of it, the whole row. */
export const OneTwoThree: Story = {
  args: { maxWidth: 600 },
  render: (args) => (
    <Box gap={3}>
      <ChoiceRow {...args}>
        <Button>Continuar</Button>
      </ChoiceRow>
      <ChoiceRow {...args}>{pair}</ChoiceRow>
      <ChoiceRow {...args}>
        <Button>Crédito</Button>
        <Button>Débito</Button>
        <Button>Pix</Button>
      </ChoiceRow>
    </Box>
  ),
};

/** `oneLineWhenAllFit`: three on one line where all fit, and the same three stacked in a pane where one does not. */
export const OneLineWhenAllFit: Story = {
  args: { label: 'Como pagar?', oneLineWhenAllFit: true },
  render: (args) => (
    <Box gap={3}>
      {[480, 240].map((width) => (
        <Box key={width} width={width} maxWidth="100%">
          <ChoiceRow {...args}>
            <Button>Crédito</Button>
            <Button variant="outline">Débito</Button>
            <Button variant="outline">Pix</Button>
          </ChoiceRow>
        </Box>
      ))}
    </Box>
  ),
};

/** `mainFirst`: the main option last on the line, taking the rest, and on top of the stack in a narrower pane. */
export const MainFirst: Story = {
  args: { mainFirst: true },
  render: (args) => (
    <Box gap={3}>
      {[400, 240].map((width) => (
        <Box key={width} width={width} maxWidth="100%">
          <ChoiceRow {...args}>
            <Button>Salvar e enviar</Button>
            <Button variant="outline">Rascunho</Button>
          </ChoiceRow>
        </Box>
      ))}
    </Box>
  ),
};

/** A label longer than the row wraps inside its stacked button; `labelAlign` places it at the start. */
export const LongLabel: Story = {
  render: (args) => (
    <Box width={260} gap={3}>
      <ChoiceRow {...args}>
        <Button>Cobrar agora no terminal que está mais perto do caixa principal</Button>
        <Button variant="outline">Cobrar depois</Button>
      </ChoiceRow>
      <ChoiceRow {...args}>
        <Button labelAlign="start">Cobrar agora no terminal que está mais perto do caixa principal</Button>
        <Button variant="outline" labelAlign="start">
          Cobrar depois
        </Button>
      </ChoiceRow>
    </Box>
  ),
};

/** An option loading, one disabled, one with an icon: each still fills its column. */
export const States: Story = {
  render: (args) => (
    <Box gap={3} maxWidth={480}>
      <ChoiceRow {...args}>
        <Button loading>Cobrar agora</Button>
        <Button variant="outline">Cobrar depois</Button>
      </ChoiceRow>
      <ChoiceRow {...args}>
        <Button icon={<Icon name="Check" size="sm" />}>Cobrar agora</Button>
        <Button variant="outline" disabled>
          Cobrar depois
        </Button>
      </ChoiceRow>
    </Box>
  ),
};

/** `RowButton` options: whole cards to press. */
export const RowButtons: Story = {
  args: { label: 'Onde entregar?' },
  render: (args) => (
    <ChoiceRow {...args}>
      <RowButton bordered radius="lg" p={2} onClick={() => undefined} aria-label="Casa">
        <Stack gap={0}>
          <Text weight="semibold">Casa</Text>
          <Text size="sm" color="secondary">Rua das Flores, 12</Text>
        </Stack>
      </RowButton>
      <RowButton bordered radius="lg" p={2} onClick={() => undefined} aria-label="Trabalho">
        <Stack gap={0}>
          <Text weight="semibold">Trabalho</Text>
          <Text size="sm" color="secondary">Avenida Central, 900</Text>
        </Stack>
      </RowButton>
    </ChoiceRow>
  ),
};
