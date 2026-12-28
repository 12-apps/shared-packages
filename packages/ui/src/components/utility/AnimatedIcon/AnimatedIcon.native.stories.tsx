import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { AnimatedIcon } from './AnimatedIcon.native';
import { Icon } from '../../../icons/Icon.native';

/**
 * The native half of the shared `BasicInteraction` test story, which runs on
 * the web only (`native-skip`): there a clickable icon stays an img, here it is
 * a button, as a screen reader should announce a control.
 */
const meta: Meta<typeof AnimatedIcon> = {
  title: 'Media/AnimatedIcon/Native',
  component: AnimatedIcon,
  parameters: { layout: 'centered' },
  tags: ['test', 'component:AnimatedIcon'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A pressable icon is a named button that answers a press. */
export const BasicInteraction: Story = {
  args: {
    children: <Icon name="Info" />,
    variant: 'rotate',
    size: 'md',
    onClick: fn(),
    dataTestId: 'animated-icon-basic',
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const animatedIcon = canvas.getByRole('button');

    await expect(animatedIcon).toHaveAttribute('data-testid', 'animated-icon-basic');
    await expect(canvas.queryByRole('img')).toBeNull();

    await userEvent.click(animatedIcon);
    await expect(args.onClick).toHaveBeenCalledTimes(1);

    await expect(animatedIcon).toHaveAttribute('aria-label');
  },
};
