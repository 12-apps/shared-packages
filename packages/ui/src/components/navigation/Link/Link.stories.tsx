import type { Meta, StoryObj } from '@storybook/react-vite';

import { Link } from './Link';
import { RecordingRouter } from './Link.stories.fixture';

const meta: Meta<typeof Link> = {
  title: 'Navigation/Link',
  component: Link,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  decorators: [(Story) => <RecordingRouter><Story /></RecordingRouter>],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const InApp: Story = {
  args: { to: '/settings', children: 'Open settings', dataTestId: 'link' },
};

export const External: Story = {
  args: { to: 'https://example.com', external: true, children: 'example.com', dataTestId: 'link' },
};

export const AsAButton: Story = {
  args: { to: '/settings', appearance: 'button', children: 'Open settings', dataTestId: 'link' },
};
