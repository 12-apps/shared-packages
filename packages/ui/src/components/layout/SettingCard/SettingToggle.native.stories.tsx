import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Pressable } from 'react-native';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { StoryGround } from './__tests__/story-ground.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { SettingToggle } from './SettingToggle.native';
import { EN_US_SETTING_SWITCH_COPY } from '../../../en-US';
import { Icon } from '../../../icons/Icon.native';
import { PT_BR_SETTING_SWITCH_COPY } from '../../../pt-BR';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 300));

/** A setting whose host keeps the value it saved. */
function Kept(props: SettingToggleProps): React.JSX.Element {
  const [checked, setChecked] = React.useState(props.checked);
  return (
    <SettingToggle
      {...props}
      checked={checked}
      onChange={async (next) => {
        await props.onChange(next);
        setChecked(next);
      }}
    />
  );
}

const meta: Meta<typeof SettingToggle> = {
  title: 'Layout/SettingToggle/Native',
  component: SettingToggle,
  args: {
    copy: EN_US_SETTING_SWITCH_COPY,
    title: 'Dark mode',
    summary: 'Use the dark palette on this device.',
    checked: false,
    onChange: wait,
    testID: 'dark',
  },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryGround>
        <Story />
      </StoryGround>
    ),
  ],
  render: (args) => <Kept {...args} />,
  tags: ['test', 'component:SettingToggle'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A tap on the title flips it: the new value and the spinner at once, then the saved value. */
export const FlipSaves: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('dark-title'));
    const control = canvas.getByRole('switch', { name: 'Dark mode' });
    await expect(control).toBeChecked();
    await expect(control).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(control).toHaveAttribute('aria-busy', 'false'));
    await expect(control).toBeChecked();
  },
};

/** A refused save goes back and says why. */
export const Refused: Story = {
  args: {
    onChange: () => Promise.reject(new Error('internal')),
    formatError: () => 'No connection. Try again.',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('switch', { name: 'Dark mode' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent('No connection. Try again.');
    await expect(canvas.getByRole('switch', { name: 'Dark mode' })).not.toBeChecked();
  },
};

/** A save that never ends, so the busy state can be looked at. */
export const Saving: Story = {
  args: { onChange: () => new Promise<void>(() => undefined) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('switch', { name: 'Dark mode' }));
    await expect(canvas.getByTestId('dark-saving')).toBeVisible();
  },
};

export const Off: Story = {};

export const On: Story = { args: { checked: true } };

export const Colour: Story = { args: { checked: true, color: 'success' } };

export const Disabled: Story = { args: { disabled: true } };

export const DisabledOn: Story = { args: { disabled: true, checked: true } };

export const NoSummary: Story = { args: { summary: undefined } };

/** `row`: the same setting with no surface, as it stands inside a group. */
export const Row: Story = { args: { variant: 'row' } };

const help = fn();

/** The control beside the title keeps its own tap. */
export const IconAndTitleAction: Story = {
  args: {
    icon: <Icon name="NotificationsActive" />,
    titleAction: (
      <Pressable role="button" aria-label="Help" onPress={help}>
        <Icon name="InfoOutlined" size="sm" />
      </Pressable>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    help.mockClear();
    await userEvent.click(canvas.getByRole('button', { name: 'Help' }));
    await expect(help).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole('switch', { name: 'Dark mode' })).not.toBeChecked();
  },
};

/** A summary that is more than text stays readable on its own. */
export const NodeSummary: Story = {
  args: {
    summary: (
      <>
        Use the dark palette
        <Text weight="bold">on this device.</Text>
      </>
    ),
  },
};

export const LongText: Story = {
  args: {
    copy: PT_BR_SETTING_SWITCH_COPY,
    icon: <Icon name="NotificationsActive" />,
    title: 'Avisar os clientes quando o pedido sair para entrega',
    summary:
      'Enviamos uma mensagem com o endereço, o nome de quem entrega e o horário previsto, assim que o pedido deixa a loja. O cliente pode desligar estes avisos na própria conta.',
    onChange: () => Promise.reject(new Error('internal')),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('switch'));
    await expect(await canvas.findByRole('alert')).toBeVisible();
    const box = canvas.getByTestId('dark').getBoundingClientRect();
    await expect(canvas.getByRole('switch').getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
  },
};

/** A mouse held on the row opens the hint of a `Tooltip` round it, and its release flips nothing. */
export const HeldRow: Story = {
  args: { onChange: fn() },
  render: (args) => (
    <PortalHost>
      <Tooltip title="Only on this device" dataTestId="hold">
        <SettingToggle {...args} />
      </Tooltip>
    </PortalHost>
  ),
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    // One `setup` for the whole press: a second one does not know the button is down.
    const user = userEvent.setup();
    const words = canvas.getByText('Use the dark palette on this device.');
    const control = canvas.getByRole('switch', { name: 'Dark mode' });
    await user.pointer({ keys: '[MouseLeft>]', target: words });
    const hint = await within(document.body).findByTestId('hold-content');
    await user.pointer({ keys: '[/MouseLeft]', target: words });
    await waitFor(() => expect(control).toHaveFocus());
    await expect(hint).toBeVisible();
    await expect(args.onChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await user.click(words);
    await waitFor(() => expect(args.onChange).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(control).toHaveFocus());
  },
};
