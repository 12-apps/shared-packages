import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { StoryGround } from './__tests__/story-ground.native';
import type { SettingGroupProps } from './SettingCard.types.native';
import { SettingGroup } from './SettingGroup.native';
import { SettingToggle } from './SettingToggle.native';
import { EN_US_SETTING_SWITCH_COPY as COPY } from '../../../en-US';

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 300));

/** A notifications group with two dependent rows, each saved on its own. */
function Notifications(props: SettingGroupProps): React.JSX.Element {
  const [on, setOn] = React.useState(props.checked);
  const [digest, setDigest] = React.useState(true);
  const [mentions, setMentions] = React.useState(false);
  return (
    <SettingGroup
      {...props}
      checked={on}
      onChange={async (next) => {
        await props.onChange(next);
        setOn(next);
      }}
    >
      <SettingToggle
        variant="row"
        copy={COPY}
        title="Weekly digest"
        summary="One e-mail on Monday with the week's activity."
        checked={digest}
        testID="digest"
        onChange={async (next) => {
          await wait();
          setDigest(next);
        }}
      />
      <SettingToggle
        variant="row"
        copy={COPY}
        title="Mentions"
        summary="Right away, whenever someone mentions you."
        checked={mentions}
        testID="mentions"
        onChange={async (next) => {
          await wait();
          setMentions(next);
        }}
      />
    </SettingGroup>
  );
}

const meta: Meta<typeof SettingGroup> = {
  title: 'Layout/SettingGroup/Native',
  component: SettingGroup,
  args: {
    copy: COPY,
    title: 'Notifications',
    summary: 'What we tell you about, and when.',
    inactiveHint: 'Turn notifications on to choose which ones you get.',
    checked: false,
    onChange: wait,
    children: null,
    testID: 'notifications',
  },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryGround>
        <Story />
      </StoryGround>
    ),
  ],
  render: (args) => <Notifications {...args} />,
  tags: ['test', 'component:SettingGroup'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The rows light once the turn-on is saved, and a row then flips on its own. */
export const TurnOn: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('notifications-title'));
    await expect(canvas.getByRole('switch', { name: 'Notifications' })).toBeChecked();
    await expect(canvas.getByTestId('notifications-hint')).toBeVisible();
    await waitFor(() => expect(canvas.queryByTestId('notifications-hint')).toBeNull());
    await userEvent.click(canvas.getByTestId('mentions-title'));
    await expect(canvas.getByRole('switch', { name: 'Mentions' })).toBeChecked();
    await waitFor(() => expect(canvas.queryByTestId('mentions-saving')).toBeNull());
  },
};

/** Main switch off: the rows are dimmed and out of reach, and the hint says why. */
export const Off: Story = {};

export const On: Story = { args: { checked: true } };

export const Colour: Story = { args: { checked: true, color: 'success' } };

export const Disabled: Story = { args: { checked: true, disabled: true } };

/** Turning on, never settled: the hint stays until the save lands. */
export const SavingTurnOn: Story = {
  args: { onChange: () => new Promise<void>(() => undefined) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('switch', { name: 'Notifications' }));
    await expect(canvas.getByTestId('notifications-saving')).toBeVisible();
    await expect(canvas.getByTestId('notifications-hint')).toBeVisible();
  },
};

export const LongText: Story = {
  args: {
    title: 'Receber pedidos fora do horário de funcionamento da loja',
    summary: 'Os pedidos entram na fila e são confirmados quando a loja abre, na ordem em que chegaram.',
    inactiveHint: 'Ative os pedidos fora do horário para escolher como cada um deles chega até você e até a sua equipe.',
  },
};
