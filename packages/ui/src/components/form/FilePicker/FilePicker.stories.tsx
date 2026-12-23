import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';

import { Button } from '../Button';
import { FilePicker, useFilePicker } from './FilePicker';

function Demo(): React.ReactElement {
  const { inputRef, open } = useFilePicker();
  return (
    <>
      <FilePicker ref={inputRef} accept="video/*" onFiles={action('onFiles')} />
      <Button onClick={open}>Pick a video</Button>
    </>
  );
}

const meta: Meta<typeof FilePicker> = {
  title: 'Form/FilePicker',
  component: FilePicker,
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof FilePicker>;

/** A press of any control opens the picker; nothing here draws the input. */
export const OpenedFromAButton: Story = { render: () => <Demo /> };
