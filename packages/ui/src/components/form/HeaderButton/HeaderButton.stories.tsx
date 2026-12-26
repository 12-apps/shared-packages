import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { fn } from 'storybook/test';

import { HeaderControlRungs } from './__stories__/header-control-rungs';
import { HeaderButton } from './HeaderButton';
import { Stack } from '../../layout/Stack/Stack';
import { Text } from '../../typography/Text/Text';

/** A glyph in the button's own ink: `onFill` on a filled one, the page's elsewhere. */
const BackIcon = <Text>←</Text>;
const AddIcon = (
  <Text color="primary" ink="onFill">
    +
  </Text>
);

const meta: Meta<typeof HeaderButton> = {
  title: 'Form/HeaderButton',
  component: HeaderButton,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:HeaderButton'],
  args: { text: 'Nova mesa', icon: AddIcon, onClick: fn() },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => (
    <Stack direction="row" gap={2} wrap align="center">
      <HeaderButton {...args} />
      <HeaderButton {...args} variant="outlined" icon={BackIcon} text="Voltar" />
      <HeaderButton {...args} variant="text" icon={BackIcon} text="Voltar" />
    </Stack>
  ),
};

/** The back action of a page header: it takes the page's ink. */
export const InheritColor: Story = {
  args: { text: 'Voltar', icon: BackIcon, variant: 'text', color: 'inherit' },
};

export const Disabled: Story = {
  render: (args) => (
    <Stack direction="row" gap={2} wrap align="center">
      <HeaderButton {...args} disabled />
      <HeaderButton {...args} disabled variant="text" color="inherit" icon={BackIcon} text="Voltar" />
    </Stack>
  ),
};

export const LongLabel: Story = {
  args: { text: 'Voltar para o mapa de mesas do salão principal', icon: BackIcon, variant: 'outlined' },
};

/** The trailing icon stays when the label hides, and the label hides below `sm` here. */
export const WithEndIcon: Story = {
  render: (args) => (
    <Stack direction="row" gap={2} wrap align="center">
      <HeaderButton {...args} variant="outlined" icon={BackIcon} text="Exportar" endIcon={<Text>▾</Text>} collapseBelow="sm" aria-haspopup="menu" aria-expanded={false} />
      <HeaderButton {...args} variant="outlined" icon={BackIcon} text="Exportar" endIcon={<Text>▾</Text>} collapseBelow="sm" disabled />
    </Stack>
  ),
};

/**
 * The header-control size token, `HEADER_CONTROL`: every control in a header bar is
 * 44 px with a 22 px glyph, and 40 px with a 20 px glyph on the narrowest phones
 * (`xxs`, 374 px and below). The button beside it is that 44 with its label shown
 * (md and up); below md it shows its icon only, at 40.
 */
export const HeaderControlToken: Story = {
  render: (args) => (
    <Stack direction="column" gap={2}>
      <HeaderControlRungs />
      <HeaderButton {...args} variant="text" color="inherit" icon={BackIcon} text="Voltar" />
    </Stack>
  ),
};
